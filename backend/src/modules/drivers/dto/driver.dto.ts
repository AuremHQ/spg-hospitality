import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export class CreateDriverDto {
  @IsString()
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  photoUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(15)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  vehicleMake?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  vehicleModel?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  vehicleNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  licenceNumber?: string;

  @IsOptional()
  @IsString()
  @Matches(DATE_RE, { message: 'licenceExpiry must be YYYY-MM-DD' })
  licenceExpiry?: string;

  @IsOptional()
  @IsString()
  @Matches(DATE_RE, { message: 'insuranceExpiry must be YYYY-MM-DD' })
  insuranceExpiry?: string;

  /** The driver's own fee in ₹ (blueprint §7). A trip's price derives from this when the app sends none. */
  @IsOptional()
  @IsNumber()
  @Min(0)
  rate?: number;

  /** The driver's own UPI id — the primary way a customer pays the driver/guide fee (blueprint §7). */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  upiId?: string;

  /** Verification document references (govt ID, licence, vehicle papers). */
  @IsOptional()
  @IsString()
  @MaxLength(512)
  govtIdUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  licenceDocUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  vehiclePapersUrl?: string;
}

export class UpdateDriverDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  photoUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(15)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  vehicleMake?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  vehicleModel?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  vehicleNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  licenceNumber?: string;

  @IsOptional()
  @IsString()
  @Matches(DATE_RE, { message: 'licenceExpiry must be YYYY-MM-DD' })
  licenceExpiry?: string;

  @IsOptional()
  @IsString()
  @Matches(DATE_RE, { message: 'insuranceExpiry must be YYYY-MM-DD' })
  insuranceExpiry?: string;

  /** The driver's own fee in ₹ (blueprint §7). */
  @IsOptional()
  @IsNumber()
  @Min(0)
  rate?: number;

  /** The driver's own UPI id — the primary way a customer pays the driver/guide fee (blueprint §7). */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  upiId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  govtIdUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  licenceDocUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  vehiclePapersUrl?: string;

  /** Super admin only. */
  @IsOptional()
  @IsBoolean()
  idVerified?: boolean;

  /** Super admin only. */
  @IsOptional()
  @IsEnum(['yes', 'no', 'pending'])
  backgroundCheck?: string;

  /** Super admin only. */
  @IsOptional()
  @IsEnum(['active', 'suspended'])
  status?: string;
}

export class VerifyDriverDto {
  /** Result of the background/police check, recorded at verification time. */
  @IsOptional()
  @IsEnum(['yes', 'no', 'pending'])
  backgroundCheck?: string;
}

/** Super admin rejects a driver/guide profile — reason is stored as the verification note. */
export class RejectDriverDto {
  @IsString()
  @MaxLength(500)
  reason!: string;
}

export class CreateGuideDto {
  @IsString()
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  photoUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(15)
  phone?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  languages?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  areas?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  themes?: string[];

  @IsOptional()
  @IsNumber()
  @Min(0)
  rate?: number;

  /** The guide's own UPI id — the primary way a customer pays the driver/guide fee (blueprint §7). */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  upiId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  govtIdUrl?: string;
}

export class UpdateGuideDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  photoUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(15)
  phone?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  languages?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  areas?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  themes?: string[];

  @IsOptional()
  @IsNumber()
  @Min(0)
  rate?: number;

  /** The guide's own UPI id — the primary way a customer pays the driver/guide fee (blueprint §7). */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  upiId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  govtIdUrl?: string;

  /** Super admin only. */
  @IsOptional()
  @IsBoolean()
  idVerified?: boolean;

  /** Super admin only. */
  @IsOptional()
  @IsEnum(['yes', 'no', 'pending'])
  backgroundCheck?: string;

  /** Super admin only. */
  @IsOptional()
  @IsEnum(['active', 'suspended'])
  status?: string;
}

export class CreateTripDto {
  @IsEnum(['driver', 'guide'])
  type!: string;

  @IsOptional()
  @IsString()
  driverId?: string;

  @IsOptional()
  @IsString()
  guideId?: string;

  /** The booking customer; defaults to the caller when the driver/guide records the trip. */
  @IsOptional()
  @IsString()
  customerId?: string;

  @IsString()
  @Matches(DATE_RE, { message: 'date must be YYYY-MM-DD' })
  date!: string;

  @IsOptional()
  @IsString()
  @Matches(TIME_RE, { message: 'timeSlot must be HH:MM (24-hour)' })
  timeSlot?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  pickupPoint?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  dropPoint?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  area?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  durationMinutes?: number;

  /**
   * The driver/guide's own fee (INR). Optional: when the app sends no
   * price, the server derives it from the profile's rate (blueprint
   * §7) and 400s only when the profile has no rate either.
   */
  @IsOptional()
  @IsNumber()
  @Min(0)
  price?: number;

  /** Book-for-guest: the guest's name. */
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

export class UpdateTripStatusDto {
  @IsEnum(['pending', 'assigned', 'en_route', 'arrived', 'completed', 'cancelled'])
  status!: string;
}

export class CancelTripDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class ShareLocationDto {
  @IsNumber()
  @Min(-90)
  @Max(90)
  lat!: number;

  @IsNumber()
  @Min(-180)
  @Max(180)
  lng!: number;

  /** Live location is consent-gated — the driver/guide must opt in per trip. */
  @IsBoolean()
  consent!: boolean;
}

export class RaiseSosDto {
  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  lat?: number;

  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  lng?: number;
}

export class RateTripDto {
  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  text?: string;
}
