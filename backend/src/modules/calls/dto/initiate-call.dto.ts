import { IsOptional, IsUUID } from 'class-validator';

/** Initiate a booking call (blueprint §5). */
export class InitiateCallDto {
  /** Link the call to a booking when the call is about one. */
  @IsOptional()
  @IsUUID()
  bookingId?: string;
}
