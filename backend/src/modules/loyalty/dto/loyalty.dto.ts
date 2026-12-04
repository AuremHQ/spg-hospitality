import { IsEnum, IsNumber, IsOptional, IsString, IsUUID, Min } from 'class-validator';
import { OFFER_TYPES } from '../../offers/dto/offer.dto';

export class RecordReferralDto {
  /** Referral code of the referrer (e.g. SPG-AB12CD). */
  @IsString()
  code!: string;

  /** New user being referred; defaults to the caller. */
  @IsOptional()
  @IsUUID()
  referredUserId?: string;
}

export class RewardReferralDto {
  /** Restaurant the reward offer belongs to. */
  @IsUUID()
  restaurantId!: string;

  @IsEnum(OFFER_TYPES)
  type!: string;

  @IsNumber()
  @Min(0.01)
  value!: number;

  /** How long the reward offer stays valid, in days (default 30). */
  @IsOptional()
  @IsNumber()
  @Min(1)
  validDays?: number;
}
