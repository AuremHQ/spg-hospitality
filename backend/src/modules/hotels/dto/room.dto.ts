import {
  IsArray,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateRoomDto {
  @IsString()
  @MaxLength(120)
  roomType!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  sizeSqft?: number;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  bedType?: string;

  @IsInt()
  @Min(1)
  maxGuests!: number;

  /** Base price per night in INR (whole rupees). */
  @IsInt()
  @Min(0)
  pricePerNight!: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  photos?: string[];
}

export class UpdateRoomDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  roomType?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  sizeSqft?: number;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  bedType?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  maxGuests?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  pricePerNight?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  photos?: string[];
}

export class SetAvailabilityDto {
  /** The date this row is for, "YYYY-MM-DD". */
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date must be YYYY-MM-DD' })
  date!: string;

  /** How many rooms of this type are free on that date. */
  @IsInt()
  @Min(0)
  roomsFree!: number;

  /** Price for that date in INR — overrides the room's base price. */
  @IsOptional()
  @IsNumber()
  @Min(0)
  priceForDate?: number;
}

export class SetAvailabilityRangeDto {
  /** First date of the range, "YYYY-MM-DD" (inclusive). */
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'from must be YYYY-MM-DD' })
  from!: string;

  /** Last date of the range, "YYYY-MM-DD" (inclusive). */
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'to must be YYYY-MM-DD' })
  to!: string;

  /** How many rooms of this type are free on each date in the range. */
  @IsInt()
  @Min(0)
  roomsFree!: number;

  /** Price for each date in INR — overrides the room's base price. */
  @IsOptional()
  @IsNumber()
  @Min(0)
  priceForDate?: number;
}

export class RejectDto {
  @IsString()
  @MaxLength(500)
  reason!: string;
}
