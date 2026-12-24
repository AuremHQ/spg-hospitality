import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  Min,
} from 'class-validator';

/** Super-admin creates a restaurant directly — it goes live approved. */
export class CreateRestaurantDto {
  @IsString()
  @MaxLength(200)
  name: string;

  @IsString()
  address: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  cuisine?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  priceForTwo?: number;

  @IsOptional()
  @IsString()
  @MaxLength(15)
  phone?: string;

  /** Restaurant's own UPI QR image URL — payment goes direct to them. */
  @IsOptional()
  @IsUrl({ require_protocol: true })
  @MaxLength(512)
  qrImageUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  fssaiLicenceNo?: string;
}

export class UpdateRestaurantDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  cuisine?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  priceForTwo?: number;

  @IsOptional()
  @IsString()
  @MaxLength(15)
  phone?: string;

  @IsOptional()
  @IsUrl({ require_protocol: true })
  @MaxLength(512)
  qrImageUrl?: string;

  @IsOptional()
  @IsIn(['pending', 'approved', 'rejected', 'suspended'])
  status?: string;
}

/** Super-admin adds a menu item with its price — goes live approved. */
export class CreateMenuItemDto {
  @IsString()
  @MaxLength(200)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsInt()
  @Min(0)
  price: number;

  @IsOptional()
  @IsIn(['fixed_price', 'a_la_carte'])
  type?: string;

  @IsOptional()
  @IsIn(['food', 'bar', 'beverages', 'dessert'])
  category?: string;

  @IsOptional()
  @IsBoolean()
  veg?: boolean;

  @IsOptional()
  @IsUrl({ require_protocol: true })
  @MaxLength(512)
  photoUrl?: string;
}
