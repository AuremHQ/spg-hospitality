import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'crypto';
import { Repository } from 'typeorm';
import { Offer } from '../../database/entities/offer.entity';
import { Referral } from '../../database/entities/referral.entity';
import type { JwtPayload } from '../auth/jwt.strategy';
import { requireSuperAdmin } from '../offers/helpers/lane2-helpers';
import type { RecordReferralDto, RewardReferralDto } from './dto/loyalty.dto';

/** Referral codes look like SPG-AB12CD. */
export function generateReferralCode(random: () => Buffer = () => randomBytes(6)): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = random();
  let code = 'SPG-';
  for (let i = 0; i < 6; i++) code += alphabet[bytes[i] % alphabet.length];
  return code;
}

/**
 * Referral-only loyalty — blueprint §14 item 12. The blueprint
 * specifies NO loyalty-points currency, so none is invented.
 *
 * Signup hook: the OTP signup path lives in AuthService
 * (verifyOtpAndLogin creates the user). This module deliberately does
 * NOT edit auth files — the app calls POST /loyalty/referrals/record
 * with the referrer's code right after a new user signs up, which is
 * the same record step the signup hook would perform. If a server-side
 * hook is wanted later, AuthService can call
 * LoyaltyService.recordReferral() after user creation (one call).
 */
@Injectable()
export class LoyaltyService {
  constructor(
    @InjectRepository(Referral)
    private readonly referrals: Repository<Referral>,
    @InjectRepository(Offer)
    private readonly offers: Repository<Offer>,
  ) {}

  /** The caller's referral code — generated on first request, stable after. */
  async getOrCreateCode(userId: string): Promise<{ code: string; userId: string }> {
    const mine = await this.referrals.find({ where: { referrerUserId: userId } });
    const holder = mine.find((r) => !r.referredUserId);
    if (holder) return { code: holder.code, userId };
    let code = generateReferralCode();
    for (let attempt = 0; attempt < 5; attempt++) {
      const clash = await this.referrals.findOne({ where: { code } });
      if (!clash) break;
      code = generateReferralCode();
    }
    const row = this.referrals.create({
      referrerUserId: userId,
      code,
      status: 'pending',
    });
    await this.referrals.save(row);
    return { code, userId };
  }

  /**
   * Record a referral: a new user signed up with `code`.
   * `referredUserId` defaults to the caller.
   */
  async recordReferral(dto: RecordReferralDto, caller: JwtPayload): Promise<Referral> {
    const referredUserId = dto.referredUserId ?? caller.sub;
    const rows = await this.referrals.find({ where: { code: dto.code } });
    const holder = rows.find((r) => !r.referredUserId);
    if (!holder) throw new NotFoundException('Referral code ' + dto.code + ' not found');
    if (holder.referrerUserId === referredUserId) {
      throw new BadRequestException('You cannot refer yourself');
    }
    const existing = await this.referrals.find({ where: { referredUserId } });
    if (existing.length > 0) {
      throw new ConflictException('This user was already referred');
    }
    const referral = this.referrals.create({
      referrerUserId: holder.referrerUserId,
      referredUserId,
      code: dto.code,
      status: 'pending',
    });
    return this.referrals.save(referral);
  }

  /** Referrals the caller made (as referrer). */
  async listMine(userId: string): Promise<Referral[]> {
    const rows = await this.referrals.find({ where: { referrerUserId: userId } });
    return rows.filter((r) => Boolean(r.referredUserId));
  }

  /** All recorded referrals — super admin, bare array. */
  async listAll(user: JwtPayload): Promise<Referral[]> {
    requireSuperAdmin(user);
    const rows = await this.referrals.find();
    return rows.filter((r) => Boolean(r.referredUserId));
  }

  /**
   * Reward a referral: creates the reward as an Offers row and links
   * it. The reward amount/type is the admin's choice per call — the
   * blueprint sets no referral reward value, so none is hardcoded.
   */
  async rewardReferral(id: string, dto: RewardReferralDto, user: JwtPayload): Promise<Referral> {
    requireSuperAdmin(user);
    const referral = await this.referrals.findOne({ where: { id } });
    if (!referral || !referral.referredUserId) {
      throw new NotFoundException('Referral ' + id + ' not found');
    }
    if (referral.status === 'rewarded') {
      throw new ConflictException('Referral ' + id + ' was already rewarded');
    }
    if (dto.type === 'flat_pct' && dto.value > 100) {
      throw new BadRequestException('flat_pct value must be between 0 and 100');
    }
    const now = new Date();
    const validDays = dto.validDays ?? 30;
    const offer = this.offers.create({
      restaurantId: dto.restaurantId,
      type: dto.type,
      value: String(dto.value),
      validFrom: now,
      validTo: new Date(now.getTime() + validDays * 24 * 60 * 60 * 1000),
      terms: 'Referral reward',
      status: 'active',
      repeatCustomer: false,
    });
    const saved = await this.offers.save(offer);
    referral.status = 'rewarded';
    referral.rewardOfferId = saved.id;
    return this.referrals.save(referral);
  }
}
