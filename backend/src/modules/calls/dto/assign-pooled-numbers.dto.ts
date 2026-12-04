import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';

/**
 * Body for POST /admin/restaurants/:id/pooled-numbers (Lane 3 admin UI).
 * Assigns the booking number and/or the support number in one call —
 * booking and support calls use SEPARATE numbers (blueprint §5).
 * At least one of the two must be provided.
 */
export class AssignPooledNumbersDto {
  @IsOptional()
  @IsString()
  @MaxLength(15)
  @Matches(/^\+?\d{6,15}$/, { message: 'bookingNumber must be 6-15 digits, optional leading +' })
  bookingNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(15)
  @Matches(/^\+?\d{6,15}$/, { message: 'supportNumber must be 6-15 digits, optional leading +' })
  supportNumber?: string;
}
