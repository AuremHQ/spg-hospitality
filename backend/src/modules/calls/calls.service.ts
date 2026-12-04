import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { resolveRestaurantId } from '../../common/helpers/resolve-restaurant';
import { Booking } from '../../database/entities/booking.entity';
import { Call } from '../../database/entities/call.entity';
import { PooledNumber } from '../../database/entities/pooled-number.entity';
import { Restaurant } from '../../database/entities/restaurant.entity';
import { User } from '../../database/entities/user.entity';
import type { JwtPayload } from '../auth/jwt.strategy';
import { NotificationEventBus } from '../notifications/notifications.event-bus';
import type { AssignPooledNumberDto } from './dto/assign-pooled-number.dto';
import type { AssignPooledNumbersDto } from './dto/assign-pooled-numbers.dto';
import type { CallConsentDto } from './dto/call-consent.dto';
import type { InitiateCallDto } from './dto/initiate-call.dto';
import { TELEPHONY_PROVIDER, type TelephonyProvider } from './providers/telephony.provider';

/** Exact disclaimer wording from blueprint §5 — plays before every call. */
export const CALL_RECORDING_DISCLAIMER =
  'This call is being recorded for SPG Hospitality quality & booking confirmation';

export interface InitiatedCall {
  disclaimer: string;
  /** The restaurant's pooled number to dial. */
  pooledNumber: string;
  /** False until a real provider (Exotel/Twilio) is live. */
  providerAvailable: boolean;
  /** Restaurant's real number when the provider is unavailable (§5 fallback). */
  fallbackDirectNumber: string | null;
  call: Call;
}

/** Mask a phone number: keep the first 3 and last 2 characters only. */
export function maskPhone(phone: string | undefined): string | undefined {
  if (!phone) return undefined;
  if (phone.length <= 5) return '*****';
  return `${phone.slice(0, 3)}******${phone.slice(-2)}`;
}

/**
 * Telephony — blueprint §5.
 *
 * Real provider NOT live (Exotel account/KYC is Teji's job, not started):
 * the stub provider makes no network calls and returns no recording URL.
 * Every call still needs the caller's in-app recording consent, is logged
 * with a masked caller phone, and falls back to the restaurant's direct
 * number while the provider is unavailable.
 */
@Injectable()
export class CallsService {
  constructor(
    @InjectRepository(Call)
    private readonly calls: Repository<Call>,
    @InjectRepository(PooledNumber)
    private readonly pooledNumbers: Repository<PooledNumber>,
    @InjectRepository(Restaurant)
    private readonly restaurants: Repository<Restaurant>,
    @InjectRepository(User)
    private readonly users: Repository<User>,
    @InjectRepository(Booking)
    private readonly bookings: Repository<Booking>,
    @Inject(TELEPHONY_PROVIDER)
    private readonly telephony: TelephonyProvider,
    private readonly events: NotificationEventBus,
  ) {}

  /** Record the caller's call-recording consent (grants stamp the time). */
  async setConsent(userId: string, dto: CallConsentDto): Promise<User> {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException(`User ${userId} not found`);
    user.callRecordingConsent = dto.consent;
    if (dto.consent) user.callRecordingConsentAt = new Date();
    return this.users.save(user);
  }

  /** Assign a pooled number to a restaurant — super admin only. */
  async assignPooledNumber(
    restaurantId: string,
    dto: AssignPooledNumberDto,
    user: JwtPayload,
  ): Promise<PooledNumber> {
    if (user.role !== 'super_admin') {
      throw new ForbiddenException('Only a super admin can assign pooled numbers');
    }
    const restaurant = await this.restaurants.findOne({ where: { id: restaurantId } });
    if (!restaurant) throw new NotFoundException(`Restaurant ${restaurantId} not found`);
    const existing = await this.pooledNumbers.findOne({ where: { number: dto.number } });
    if (existing && (existing.restaurantId !== restaurantId || existing.type !== dto.type)) {
      throw new ConflictException(`Number ${dto.number} is already assigned elsewhere`);
    }
    let pooled: PooledNumber;
    if (existing) {
      existing.status = 'assigned';
      pooled = await this.pooledNumbers.save(existing);
    } else {
      pooled = await this.pooledNumbers.save(
        this.pooledNumbers.create({
          number: dto.number,
          restaurantId,
          type: dto.type,
          status: 'assigned',
        }),
      );
    }
    // The booking number is the one customers see for the restaurant;
    // the support number lives in its own column (never mixed, §5).
    if (dto.type === 'booking') {
      restaurant.pooledNumber = dto.number;
    } else {
      restaurant.supportNumber = dto.number;
    }
    await this.restaurants.save(restaurant);
    return pooled;
  }

  /**
   * Admin bulk assign (Lane 3): POST /admin/restaurants/:id/pooled-numbers
   * with { bookingNumber, supportNumber }. Assigns whichever is provided.
   */
  async assignPooledNumbers(
    restaurantId: string,
    dto: AssignPooledNumbersDto,
    user: JwtPayload,
  ): Promise<{ booking: PooledNumber | null; support: PooledNumber | null }> {
    if (!dto.bookingNumber && !dto.supportNumber) {
      throw new BadRequestException('Provide bookingNumber and/or supportNumber');
    }
    const booking = dto.bookingNumber
      ? await this.assignPooledNumber(
          restaurantId,
          { number: dto.bookingNumber, type: 'booking' },
          user,
        )
      : null;
    const support = dto.supportNumber
      ? await this.assignPooledNumber(
          restaurantId,
          { number: dto.supportNumber, type: 'support' },
          user,
        )
      : null;
    return { booking, support };
  }

  /**
   * Initiate a call: requires the caller's recording consent (403 without
   * it), returns the pooled number to dial plus the provider flag and the
   * fallback direct number, and creates the call log row.
   */
  async initiateCall(
    restaurantId: string,
    dto: InitiateCallDto,
    user: JwtPayload,
  ): Promise<InitiatedCall> {
    const caller = await this.users.findOne({ where: { id: user.sub } });
    if (!caller) throw new NotFoundException(`User ${user.sub} not found`);
    if (!caller.callRecordingConsent) {
      throw new ForbiddenException(
        'Call recording consent is required before a call can connect. ' +
          'Please accept call recording in the app and try again.',
      );
    }
    const restaurant = await this.restaurants.findOne({ where: { id: restaurantId } });
    if (!restaurant) throw new NotFoundException(`Restaurant ${restaurantId} not found`);
    let bookingId: string | undefined;
    if (dto.bookingId) {
      const booking = await this.bookings.findOne({ where: { id: dto.bookingId } });
      if (!booking) throw new NotFoundException(`Booking ${dto.bookingId} not found`);
      if (booking.restaurantId !== restaurantId) {
        throw new BadRequestException('That booking is for a different restaurant');
      }
      bookingId = booking.id;
    }
    const pooled = await this.pooledNumbers.findOne({
      where: { restaurantId, type: 'booking', status: 'assigned' },
    });
    const pooledNumber = pooled?.number ?? restaurant.pooledNumber ?? null;
    if (!pooledNumber) {
      throw new NotFoundException(
        `No pooled booking number is assigned to restaurant ${restaurantId} yet`,
      );
    }
    const result = await this.telephony.initiateCall(pooledNumber, restaurant.phone ?? '');
    const call = await this.calls.save(
      this.calls.create({
        callerPhoneMasked: maskPhone(caller.phone),
        restaurantId,
        bookingId,
        pooledNumberUsed: pooledNumber,
        startTime: new Date(),
        recordingUrl: result.recordingUrl ?? undefined,
        outcome: 'connected',
      }),
    );
    // Push first (§5): "SPG Hospitality Booking Call Active".
    this.events.emitEvent({
      type: 'booking_call_started',
      userId: user.sub,
      channel: 'push',
      template: 'booking_call_started',
      vars: { restaurant: restaurant.name, id: bookingId ?? call.id },
      relatedBookingId: bookingId,
    });
    return {
      disclaimer: CALL_RECORDING_DISCLAIMER,
      pooledNumber,
      providerAvailable: result.providerAvailable,
      fallbackDirectNumber: result.providerAvailable ? null : (restaurant.phone ?? null),
      call,
    };
  }

  /**
   * Call log for a restaurant — its own admin, super admin, or a customer
   * seeing ONLY their own calls (merge fix: the app's customer-facing call
   * history screen calls this endpoint; a customer must never see another
   * caller's rows — the call log stores only a masked caller phone).
   */
  async listCalls(restaurantId: string, user: JwtPayload): Promise<Call[]> {
    const resolvedId = await resolveRestaurantId(this.restaurants, restaurantId, user);
    const restaurant = await this.restaurants.findOne({ where: { id: resolvedId } });
    if (!restaurant) throw new NotFoundException(`Restaurant ${resolvedId} not found`);
    if (user.role === 'customer') {
      const caller = await this.users.findOne({ where: { id: user.sub } });
      const masked = maskPhone(caller?.phone);
      if (!masked) return [];
      return this.calls.find({
        where: { restaurantId: resolvedId, callerPhoneMasked: masked },
        order: { createdAt: 'DESC' },
      });
    }
    if (user.role === 'restaurant_admin' && restaurant.adminUserId !== user.sub) {
      throw new ForbiddenException('This restaurant is not yours');
    }
    if (user.role !== 'restaurant_admin' && user.role !== 'super_admin') {
      throw new ForbiddenException(`Role '${user.role}' cannot see call logs`);
    }
    return this.calls.find({
      where: { restaurantId: resolvedId },
      order: { createdAt: 'DESC' },
    });
  }

  /** Call detail incl. recording_url (null from the stub until live). */
  async getCall(id: string, user: JwtPayload): Promise<Call> {
    const call = await this.calls.findOne({ where: { id } });
    if (!call) throw new NotFoundException(`Call ${id} not found`);
    if (user.role === 'super_admin') return call;
    if (user.role === 'restaurant_admin') {
      const restaurant = await this.restaurants.findOne({ where: { id: call.restaurantId } });
      if (restaurant?.adminUserId === user.sub) return call;
    }
    throw new ForbiddenException('This call is not yours');
  }
}
