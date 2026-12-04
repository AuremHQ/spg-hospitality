import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Commission } from '../../database/entities/commission.entity';
import { Remittance } from '../../database/entities/remittance.entity';
import type { JwtPayload } from '../auth/jwt.strategy';
import type { ListCommissionsDto } from './dto/commission.dto';

/**
 * Placeholder default — the blueprint §7 worked example uses 10%, but the
 * exact % is still open (Section 16 Q2); Teji to decide.
 */
export const DEFAULT_COMMISSION_RATE = 10;

/** The rate is a placeholder until Teji decides (Section 16 Q2). */
export const COMMISSION_RATE_NOTE =
  'Placeholder default — the exact commission % is still open (blueprint Section 16 Q2); Teji to decide.';

/** Remittance period — §16 Q3 is still OPEN, so this is a setting, never a hardcoded schedule. */
export type RemittancePeriod = 'weekly' | 'monthly';
export const REMITTANCE_PERIODS: RemittancePeriod[] = ['weekly', 'monthly'];
export const DEFAULT_REMITTANCE_PERIOD: RemittancePeriod = 'weekly';
/** Days in each remittance period (used only for the overdue cut-off). */
export const REMITTANCE_PERIOD_DAYS: Record<RemittancePeriod, number> = {
  weekly: 7,
  monthly: 30,
};

export interface CommissionSettings {
  rate: number;
  note: string;
  /** Remittance period setting (blueprint §16 Q3, still open). */
  remittancePeriod: RemittancePeriod;
}

export interface CreateCommissionInput {
  tripId: string;
  driverId?: string;
  guideId?: string;
  /** The driver/guide's own fee (INR) — the customer pays it directly. */
  fee: number;
  /** Overrides the current setting for this one commission. */
  rate?: number;
}

export interface CommissionFilter {
  driverId?: string;
  guideId?: string;
  status?: string;
}

export interface SubmitRemittanceInput {
  commissionId: string;
  amount: number;
  bankRef?: string;
}

/** A due commission past its remittance period, with the overdue cut-off attached. */
export interface OverdueCommission {
  id: string;
  tripId: string;
  driverId?: string;
  guideId?: string;
  fee: number;
  commissionRate: string;
  commissionDue: number;
  status: string;
  /** Last day of the remittance period (YYYY-MM-DD, UTC). */
  dueDate: string;
  daysOverdue: number;
  createdAt: Date;
}

/**
 * Commissions — Model A (blueprint §7, §18). SPG's commission is a % of the
 * DRIVER/GUIDE's own fee, remitted by the driver/guide to SPG. SPG never
 * holds customer money and never pays the driver/guide.
 *
 * Deliberately NOT built here: any commission on a guest restaurant booking —
 * that is an open question (blueprint Section 16), so no commission is ever
 * computed from a booking's bill or booked_price.
 *
 * The rate setting lives in memory for now: there is no admin-settings table
 * yet (it lands with admin.settings.service). A restart resets it to the
 * placeholder default above.
 */
@Injectable()
export class CommissionsService {
  private rate = DEFAULT_COMMISSION_RATE;
  private remittancePeriod: RemittancePeriod = DEFAULT_REMITTANCE_PERIOD;

  constructor(
    @InjectRepository(Commission)
    private readonly commissions: Repository<Commission>,
    @InjectRepository(Remittance)
    private readonly remittances: Repository<Remittance>,
  ) {}

  /** SPG's commission on a fee, in rupees, rounded to paise. */
  calculateCommission(fee: number, rate: number): number {
    if (fee < 0) throw new BadRequestException('fee cannot be negative');
    if (rate < 0 || rate > 100) throw new BadRequestException('rate must be between 0 and 100');
    return Math.round(((fee * rate) / 100) * 100) / 100;
  }

  getSettings(): CommissionSettings {
    return { rate: this.rate, note: COMMISSION_RATE_NOTE, remittancePeriod: this.remittancePeriod };
  }

  updateSettings(rate?: number, remittancePeriod?: RemittancePeriod): CommissionSettings {
    if (rate !== undefined) {
      if (rate < 0 || rate > 100) {
        throw new BadRequestException('rate must be between 0 and 100');
      }
      this.rate = rate;
    }
    if (remittancePeriod !== undefined) {
      if (!REMITTANCE_PERIODS.includes(remittancePeriod)) {
        throw new BadRequestException('remittancePeriod must be weekly or monthly');
      }
      this.remittancePeriod = remittancePeriod;
    }
    return this.getSettings();
  }

  /** Record the commission due on one driver/guide trip (Model A). */
  async createForTrip(input: CreateCommissionInput): Promise<Commission> {
    const hasDriver = Boolean(input.driverId);
    const hasGuide = Boolean(input.guideId);
    if (hasDriver === hasGuide) {
      throw new BadRequestException('Exactly one of driverId or guideId is required');
    }
    if (input.fee < 0) throw new BadRequestException('fee cannot be negative');
    const rate = input.rate ?? this.rate;
    if (rate < 0 || rate > 100) throw new BadRequestException('rate must be between 0 and 100');
    const commission = this.commissions.create({
      tripId: input.tripId,
      driverId: input.driverId,
      guideId: input.guideId,
      fee: input.fee,
      commissionRate: rate.toFixed(2),
      commissionDue: this.calculateCommission(input.fee, rate),
      status: 'due',
    });
    return this.commissions.save(commission);
  }

  async list(filter: CommissionFilter = {}): Promise<Commission[]> {
    const where: Record<string, unknown> = {};
    if (filter.driverId) where['driverId'] = filter.driverId;
    if (filter.guideId) where['guideId'] = filter.guideId;
    if (filter.status) where['status'] = filter.status;
    return this.commissions.find({ where, order: { createdAt: 'DESC' } });
  }

  /**
   * List with role scoping: drivers/guides see only their own commissions;
   * super admin sees all (with the query filter).
   */
  async listForUser(user: JwtPayload, query: ListCommissionsDto): Promise<Commission[]> {
    if (user.role === 'driver') return this.list({ driverId: user.sub });
    if (user.role === 'guide') return this.list({ guideId: user.sub });
    return this.list(query);
  }

  /** Super admin marks a due commission received (remittance approved). */
  async approve(id: string): Promise<Commission> {
    const commission = await this.loadCommission(id);
    if (commission.status !== 'due') {
      throw new ConflictException(
        `Only a due commission can be approved (now ${commission.status})`,
      );
    }
    commission.status = 'received';
    return this.commissions.save(commission);
  }

  /** Super admin waives a due commission. */
  async waive(id: string): Promise<Commission> {
    const commission = await this.loadCommission(id);
    if (commission.status !== 'due') {
      throw new ConflictException(`Only a due commission can be waived (now ${commission.status})`);
    }
    commission.status = 'waived';
    return this.commissions.save(commission);
  }

  // ---- Remittances (Model A — driver/guide remits to SPG, §7) ----

  /**
   * A driver/guide records that they remitted a commission to SPG
   * (bank transfer/UPI) with the bank reference. Status starts 'due'
   * until super admin approves it.
   */
  async submitRemittance(input: SubmitRemittanceInput, user: JwtPayload): Promise<Remittance> {
    const commission = await this.loadCommission(input.commissionId);
    if (commission.status !== 'due') {
      throw new ConflictException(
        `Only a due commission can be remitted (now ${commission.status})`,
      );
    }
    if (user.role === 'driver' && commission.driverId !== user.sub) {
      throw new ForbiddenException('You can only remit your own commissions');
    }
    if (user.role === 'guide' && commission.guideId !== user.sub) {
      throw new ForbiddenException('You can only remit your own commissions');
    }
    if (user.role !== 'driver' && user.role !== 'guide') {
      throw new ForbiddenException('Only drivers and guides remit commissions');
    }
    if (input.amount <= 0) throw new BadRequestException('amount must be greater than 0');
    if (input.amount > commission.commissionDue) {
      throw new BadRequestException(
        `amount cannot exceed the commission due (${commission.commissionDue})`,
      );
    }
    const remittance = this.remittances.create({
      commissionId: commission.id,
      amount: input.amount,
      bankRef: input.bankRef,
      status: 'due',
      remittedAt: new Date(),
    });
    return this.remittances.save(remittance);
  }

  /**
   * Remittance list with role scoping: drivers/guides see only their
   * own; super admin sees all (bare array — admin wire rule).
   */
  async listRemittances(user: JwtPayload): Promise<Remittance[]> {
    if (user.role === 'super_admin') {
      return this.remittances.find({ order: { createdAt: 'DESC' } });
    }
    if (user.role !== 'driver' && user.role !== 'guide') {
      throw new ForbiddenException('Only drivers, guides and super admin can list remittances');
    }
    const mine = await this.list({
      driverId: user.role === 'driver' ? user.sub : undefined,
      guideId: user.role === 'guide' ? user.sub : undefined,
    });
    if (mine.length === 0) return [];
    const ids = mine.map((c) => c.id);
    return this.remittances.find({
      where: ids.map((id) => ({ commissionId: id })),
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Super admin approves a remittance (reference checked against SPG's
   * bank account): remittance → received with approved_at, and the
   * commission itself → received.
   */
  async approveRemittance(id: string): Promise<Remittance> {
    const remittance = await this.remittances.findOne({ where: { id } });
    if (!remittance) throw new NotFoundException(`Remittance ${id} not found`);
    if (remittance.status !== 'due') {
      throw new ConflictException(
        `Only a due remittance can be approved (now ${remittance.status})`,
      );
    }
    remittance.status = 'received';
    remittance.approvedAt = new Date();
    const saved = await this.remittances.save(remittance);
    const commission = await this.loadCommission(remittance.commissionId);
    if (commission.status === 'due') {
      commission.status = 'received';
      await this.commissions.save(commission);
    }
    return saved;
  }

  /**
   * Due commissions past the remittance period (weekly/monthly setting).
   * The period is configurable — §16 Q3 is still open, so the cut-off
   * is always computed from the current setting, never hardcoded.
   */
  async listOverdue(now = new Date()): Promise<OverdueCommission[]> {
    const days = REMITTANCE_PERIOD_DAYS[this.remittancePeriod];
    const due = await this.list({ status: 'due' });
    const overdue: OverdueCommission[] = [];
    for (const commission of due) {
      const createdAt = new Date(commission.createdAt).getTime();
      const dueAt = createdAt + days * 24 * 60 * 60 * 1000;
      if (now.getTime() <= dueAt) continue;
      const dueDate = new Date(dueAt);
      const pad = (n: number): string => String(n).padStart(2, '0');
      overdue.push({
        id: commission.id,
        tripId: commission.tripId,
        driverId: commission.driverId,
        guideId: commission.guideId,
        fee: commission.fee,
        commissionRate: commission.commissionRate,
        commissionDue: commission.commissionDue,
        status: commission.status,
        dueDate: `${dueDate.getUTCFullYear()}-${pad(dueDate.getUTCMonth() + 1)}-${pad(dueDate.getUTCDate())}`,
        daysOverdue: Math.floor((now.getTime() - dueAt) / (24 * 60 * 60 * 1000)),
        createdAt: commission.createdAt,
      });
    }
    return overdue.sort((a, b) => b.daysOverdue - a.daysOverdue);
  }

  private async loadCommission(id: string): Promise<Commission> {
    const commission = await this.commissions.findOne({ where: { id } });
    if (!commission) throw new NotFoundException(`Commission ${id} not found`);
    return commission;
  }
}
