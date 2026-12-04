import {
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';
import { TIME_SLOT_PATTERN } from '../logic/availability';

export class CreateBookingDto {
  @IsUUID()
  restaurantId!: string;

  /** Booking date, "YYYY-MM-DD" (IST). Must not be in the past. */
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date must be YYYY-MM-DD' })
  date!: string;

  /** Slot start time, "HH:MM" 24-hour (e.g. "19:00"). */
  @IsString()
  @Matches(TIME_SLOT_PATTERN, { message: 'timeSlot must be HH:MM (24-hour)' })
  timeSlot!: string;

  @IsInt()
  @Min(1)
  partySize!: number;

  @IsOptional()
  @IsEnum(['indoor', 'rooftop', 'bar'])
  areaPreference?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  specialRequests?: string;

  @IsOptional()
  @IsEnum(['app', 'call', 'walk-in'])
  source?: string;

  @IsOptional()
  @IsEnum(['direct', 'with_driver', 'with_guide', 'company'])
  bookingChannel?: string;

  @IsOptional()
  @IsEnum(['GROUP', 'FIT'])
  bookingType?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  groupContactPerson?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  groupSize?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  groupRate?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  depositAmount?: number;

  @IsOptional()
  @IsEnum(['pending', 'paid', 'refunded'])
  depositStatus?: string;

  @IsOptional()
  @IsUUID()
  driverId?: string;

  @IsOptional()
  @IsUUID()
  guideId?: string;

  @IsOptional()
  @IsUUID()
  companyId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  guestName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(15)
  guestPhone?: string;

  @IsOptional()
  @IsUUID()
  callId?: string;
}

export class CancelBookingDto {
  /** Why the booking was cancelled. Recorded in the log — there is no
   * cancellation_reason column on the Phase 1 bookings table, and no fee is
   * computed in Phase 2 (no per-restaurant cancellation-window field exists). */
  @IsString()
  @MaxLength(500)
  reason!: string;
}
