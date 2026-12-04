import { IsInt, IsOptional, IsString, Matches, MaxLength, Min } from 'class-validator';

export class CreateHotelBookingDto {
  @IsString()
  hotelId!: string;

  @IsString()
  roomId!: string;

  /** Check-in date, "YYYY-MM-DD". Must not be in the past. */
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'checkIn must be YYYY-MM-DD' })
  checkIn!: string;

  /** Check-out date, "YYYY-MM-DD". Must be after check-in. */
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'checkOut must be YYYY-MM-DD' })
  checkOut!: string;

  @IsInt()
  @Min(1)
  guests!: number;

  /** How many rooms of this type (default 1). */
  @IsOptional()
  @IsInt()
  @Min(1)
  rooms?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  specialRequests?: string;

  /** Book-for-guest: the guest's name (driver/guide books for their guest, blueprint §3). */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  guestName?: string;

  /** Book-for-guest: the guest's phone. */
  @IsOptional()
  @IsString()
  @MaxLength(15)
  guestPhone?: string;
}

export class CancelHotelBookingDto {
  /** Why the booking was cancelled. Recorded in the log. */
  @IsString()
  @MaxLength(500)
  reason!: string;
}
