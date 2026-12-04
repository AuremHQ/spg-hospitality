import { IsEnum, IsString, Matches, MaxLength } from 'class-validator';

/** Assign a pooled number to a restaurant (blueprint §5). Super admin only. */
export class AssignPooledNumberDto {
  /** Virtual number from the provider pool (E.164, e.g. +911140000001). */
  @IsString()
  @MaxLength(15)
  @Matches(/^\+?\d{6,15}$/, { message: 'number must be 6-15 digits, optional leading +' })
  number!: string;

  /** Booking calls and support calls use SEPARATE numbers — they never mix. */
  @IsEnum(['booking', 'support'])
  type!: string;
}
