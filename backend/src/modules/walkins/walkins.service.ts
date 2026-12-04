import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, Repository } from 'typeorm';
import { resolveRestaurantId } from '../../common/helpers/resolve-restaurant';
import { Restaurant } from '../../database/entities/restaurant.entity';
import { Walkin } from '../../database/entities/walkin.entity';
import type { JwtPayload } from '../auth/jwt.strategy';
import type { JoinWaitlistDto } from './dto/join-waitlist.dto';

/**
 * Public-safe waitlist status — what the customer app polls by
 * walk-in id (merge fix, Phase 4). No guest name/phone: the id is
 * the only key (UUID, unguessable) and the payload carries no PII.
 */
export interface WalkinStatus {
  id: string;
  restaurantId: string;
  waitlistNumber: number;
  /** 1-based place among today's live parties, null once finished. */
  position: number | null;
  partySize: number;
  status: string;
  estimatedWaitMinutes?: number;
  joinedAt: Date;
  calledAt?: Date;
}

/** Statuses that still hold a place in the live queue. */
const ACTIVE_STATUSES = ['waiting', 'called', 'ready'];

/** Minutes added per party ahead in the queue (documented simple rule). */
export const WAIT_MINUTES_PER_PARTY = 10;

/** Queue display order: live parties first, then finished ones. */
const STATUS_ORDER: Record<string, number> = {
  waiting: 0,
  called: 1,
  ready: 2,
  seated: 3,
  left: 4,
  expired: 5,
};

/** Allowed transitions: from-status → to-statuses. Anything else is a 409. */
const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  waiting: ['called', 'left', 'expired'],
  called: ['ready', 'seated', 'left', 'expired'],
  ready: ['seated', 'left'],
  seated: [],
  left: [],
  expired: [],
};

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function endOfToday(): Date {
  const d = new Date();
  d.setHours(23, 59, 59, 999);
  return d;
}

/**
 * Restaurant walk-in waitlist — blueprint §4, §11.
 *
 * - Join is public (a guest at the door): party size + name + phone.
 *   waitlistNumber is the next number for this restaurant TODAY — it
 *   restarts at 1 each calendar day (server-local day).
 * - Estimated wait = queue position × 10 minutes, where position is
 *   1-based among the parties still in the queue (waiting/called/ready).
 *   The first party in line waits ~10 minutes.
 * - The live queue (GET) returns today's entries, waiting/called/ready
 *   first, then seated/left/expired, each group in join order.
 * - Transitions are a fixed state machine; an illegal move is a 409.
 *   Only the restaurant's own admin (or super admin) sees or moves the
 *   queue. `expired` is the worker's transition for parties that never
 *   answered the call.
 */
@Injectable()
export class WalkinsService {
  constructor(
    @InjectRepository(Walkin)
    private readonly walkins: Repository<Walkin>,
    @InjectRepository(Restaurant)
    private readonly restaurants: Repository<Restaurant>,
  ) {}

  /** Join today's waitlist — returns the new entry with its number + wait. */
  async join(restaurantId: string, dto: JoinWaitlistDto): Promise<Walkin> {
    const restaurant = await this.restaurants.findOne({ where: { id: restaurantId } });
    if (!restaurant) throw new NotFoundException(`Restaurant ${restaurantId} not found`);
    const today = await this.walkins.find({
      where: {
        restaurantId,
        joinedAt: Between(startOfToday(), endOfToday()),
      },
    });
    const waitlistNumber = today.reduce((max, w) => Math.max(max, w.waitlistNumber), 0) + 1;
    const activeAhead = today.filter((w) => ACTIVE_STATUSES.includes(w.status)).length;
    const estimatedWaitMinutes = (activeAhead + 1) * WAIT_MINUTES_PER_PARTY;
    const walkin = this.walkins.create({
      restaurantId,
      partySize: dto.partySize,
      guestName: dto.guestName,
      guestPhone: dto.guestPhone,
      waitlistNumber,
      estimatedWaitMinutes,
      status: 'waiting',
    });
    return this.walkins.save(walkin);
  }

  /** Today's queue for one restaurant — live parties first. */
  async list(restaurantId: string, user: JwtPayload): Promise<Walkin[]> {
    const resolvedId = await resolveRestaurantId(this.restaurants, restaurantId, user);
    const restaurant = await this.restaurants.findOne({ where: { id: resolvedId } });
    if (!restaurant) throw new NotFoundException(`Restaurant ${resolvedId} not found`);
    await this.assertRestaurantAccess(restaurant, user);
    const today = await this.walkins.find({
      where: {
        restaurantId: resolvedId,
        joinedAt: Between(startOfToday(), endOfToday()),
      },
    });
    return today.sort(
      (a, b) =>
        (STATUS_ORDER[a.status] ?? 99) - (STATUS_ORDER[b.status] ?? 99) ||
        a.joinedAt.getTime() - b.joinedAt.getTime(),
    );
  }

  /** Call the party: waiting → called, stamps calledAt. */
  async call(id: string, user: JwtPayload): Promise<Walkin> {
    return this.transition(id, 'called', user, (walkin) => {
      walkin.calledAt = new Date();
    });
  }

  /** The called party answered and is ready: called → ready. */
  async ready(id: string, user: JwtPayload): Promise<Walkin> {
    return this.transition(id, 'ready', user);
  }

  /** Seat the party: ready (or called) → seated, stamps seatedAt. */
  async seated(id: string, user: JwtPayload): Promise<Walkin> {
    return this.transition(id, 'seated', user, (walkin) => {
      walkin.seatedAt = new Date();
    });
  }

  /** The party left the queue: waiting/called/ready → left. */
  async left(id: string, user: JwtPayload): Promise<Walkin> {
    return this.transition(id, 'left', user);
  }

  /** Worker transition for a party that never answered: waiting/called → expired. */
  async expired(id: string, user: JwtPayload): Promise<Walkin> {
    return this.transition(id, 'expired', user);
  }

  /**
   * Public status for one waitlist entry (merge fix, Phase 4) — the
   * customer app polls this by the id returned at join. No auth: the
   * UUID is the key, and the payload carries no guest name/phone.
   */
  async status(id: string): Promise<WalkinStatus> {
    const walkin = await this.walkins.findOne({ where: { id } });
    if (!walkin) throw new NotFoundException(`Walk-in ${id} not found`);
    return this.toStatus(walkin);
  }

  /**
   * Public leave (merge fix, Phase 4) — the guest leaves the queue
   * from the app. Only a live party (waiting/called/ready) may leave;
   * anything else is a 409. Returns the public status shape.
   */
  async leavePublic(id: string): Promise<WalkinStatus> {
    const walkin = await this.walkins.findOne({ where: { id } });
    if (!walkin) throw new NotFoundException(`Walk-in ${id} not found`);
    if (!ACTIVE_STATUSES.includes(walkin.status)) {
      throw new ConflictException(
        `A ${walkin.status} party cannot leave (allowed: waiting, called, ready)`,
      );
    }
    walkin.status = 'left';
    await this.walkins.save(walkin);
    return this.toStatus(walkin);
  }

  /** Public-safe shape for one entry, with its live queue position. */
  private async toStatus(walkin: Walkin): Promise<WalkinStatus> {
    let position: number | null = null;
    if (ACTIVE_STATUSES.includes(walkin.status)) {
      const today = await this.walkins.find({
        where: {
          restaurantId: walkin.restaurantId,
          joinedAt: Between(startOfToday(), endOfToday()),
        },
      });
      const ahead = today.filter(
        (w) =>
          ACTIVE_STATUSES.includes(w.status) &&
          w.waitlistNumber < walkin.waitlistNumber,
      ).length;
      position = ahead + 1;
    }
    return {
      id: walkin.id,
      restaurantId: walkin.restaurantId,
      waitlistNumber: walkin.waitlistNumber,
      position,
      partySize: walkin.partySize,
      status: walkin.status,
      estimatedWaitMinutes: walkin.estimatedWaitMinutes,
      joinedAt: walkin.joinedAt,
      calledAt: walkin.calledAt,
    };
  }

  private async transition(
    id: string,
    target: string,
    user: JwtPayload,
    stamp?: (walkin: Walkin) => void,
  ): Promise<Walkin> {
    const walkin = await this.walkins.findOne({ where: { id } });
    if (!walkin) throw new NotFoundException(`Walk-in ${id} not found`);
    const restaurant = await this.restaurants.findOne({
      where: { id: walkin.restaurantId },
    });
    if (!restaurant) throw new NotFoundException(`Restaurant ${walkin.restaurantId} not found`);
    await this.assertRestaurantAccess(restaurant, user);
    if (!(ALLOWED_TRANSITIONS[walkin.status] ?? []).includes(target)) {
      throw new ConflictException(
        `A ${walkin.status} party cannot move to ${target} (allowed: ${
          (ALLOWED_TRANSITIONS[walkin.status] ?? []).join(', ') || 'none'
        })`,
      );
    }
    walkin.status = target;
    stamp?.(walkin);
    return this.walkins.save(walkin);
  }

  /** Restaurant admins act only on their own restaurant; super admin on any. */
  private async assertRestaurantAccess(restaurant: Restaurant, user: JwtPayload): Promise<void> {
    if (user.role === 'super_admin') return;
    if (user.role !== 'restaurant_admin') {
      throw new ForbiddenException(`Role '${user.role}' cannot manage the waitlist`);
    }
    if (restaurant.adminUserId !== user.sub) {
      throw new ForbiddenException('This restaurant is not yours');
    }
  }
}
