import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

/** Offer types — blueprint §11 (same four as the Offers table). */
export const OFFER_TYPES = ['flat_pct', 'flat_amt', 'happy_hour', 'prebook'] as const;

export class CreateOfferDto {
  @IsEnum(OFFER_TYPES)
  type!: string;

  @IsNumber()
  @Min(0.01)
  value!: number;

  @IsDateString()
  validFrom!: string;

  @IsDateString()
  validTo!: string;

  @IsOptional()
  @IsString()
  terms?: string;

  /** Repeat-customer offer (blueprint §14 item 12). */
  @IsOptional()
  @IsBoolean()
  repeatCustomer?: boolean;
}

export class UpdateOfferDto {
  @IsOptional()
  @IsEnum(OFFER_TYPES)
  type?: string;

  @IsOptional()
  @IsNumber()
  @Min(0.01)
  value?: number;

  @IsOptional()
  @IsDateString()
  validFrom?: string;

  @IsOptional()
  @IsDateString()
  validTo?: string;

  @IsOptional()
  @IsString()
  terms?: string;

  @IsOptional()
  @IsBoolean()
  repeatCustomer?: boolean;
}

export class ListOffersQueryDto {
  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  repeatCustomer?: string;

  @IsOptional()
  @IsString()
  page?: string;

  @IsOptional()
  @IsString()
  limit?: string;
}
