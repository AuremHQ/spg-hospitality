import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export const STORE_STATUSES = ['pending', 'approved', 'rejected'] as const;
export const DISCOUNT_TYPES = ['flat_pct', 'flat_amt'] as const;

export class CreateStoreDto {
  @IsString()
  @MaxLength(200)
  name!: string;

  @IsString()
  address!: string;

  @IsOptional()
  @IsNumber()
  latitude?: number;

  @IsOptional()
  @IsNumber()
  longitude?: number;

  @IsOptional()
  photos?: Record<string, unknown>[] | Record<string, unknown>;

  /** Owner contact — stored only, never returned by any endpoint. */
  @IsOptional()
  @IsString()
  @MaxLength(15)
  ownerContact?: string;
}

export class UpdateStoreDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsNumber()
  latitude?: number;

  @IsOptional()
  @IsNumber()
  longitude?: number;

  @IsOptional()
  photos?: Record<string, unknown>[] | Record<string, unknown>;
}

export class CreateItemDto {
  @IsString()
  @MaxLength(200)
  name!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsNumber()
  @Min(0)
  price!: number;

  @IsOptional()
  @IsString()
  photo?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  stock?: number;

  @IsOptional()
  @IsBoolean()
  available?: boolean;
}

export class UpdateItemDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  price?: number;

  @IsOptional()
  @IsString()
  photo?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  stock?: number;

  @IsOptional()
  @IsBoolean()
  available?: boolean;
}

export class CreateDiscountDto {
  @IsEnum(DISCOUNT_TYPES)
  type!: string;

  @IsNumber()
  @Min(0.01)
  value!: number;

  @IsOptional()
  @IsString()
  terms?: string;

  @IsDateString()
  validFrom!: string;

  @IsDateString()
  validTo!: string;
}

export class ApplyDiscountDto {
  /** Original price the discount applies to (INR). */
  @IsNumber()
  @Min(0.01)
  price!: number;
}
