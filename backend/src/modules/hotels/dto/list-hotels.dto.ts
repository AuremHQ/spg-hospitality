import { Type } from 'class-transformer';
import { IsIn, IsNumber, IsOptional, IsString, Matches, Max, Min } from 'class-validator';

export type HotelSort = 'rating' | 'name' | 'price';

/** Query params for GET /hotels (blueprint §8 search + filters). */
export class ListHotelsDto {
  /** Matches hotel name or address (case-insensitive substring). */
  @IsOptional()
  @IsString()
  q?: string;

  /** Area search — matches the address (e.g. "Connaught Place"). */
  @IsOptional()
  @IsString()
  area?: string;

  /**
   * City search — same as area (the app sends `city`, blueprint §8
   * says "city/area"). Merge fix (Phase 5): without this field the
   * global ValidationPipe (forbidNonWhitelisted) 400s every app search.
   * When both are given, city wins.
   */
  @IsOptional()
  @IsString()
  city?: string;

  /** Minimum star rating (1–5). */
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(5)
  minStars?: number;

  /** Amenity that must be present, e.g. "wifi", "pool", "parking". */
  @IsOptional()
  @IsString()
  amenity?: string;

  /**
   * Check-in date for availability filtering, "YYYY-MM-DD". Merge fix
   * (Phase 5): the app sends checkIn/checkOut/guests on every search —
   * undeclared fields 400 under forbidNonWhitelisted.
   */
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'checkIn must be YYYY-MM-DD' })
  checkIn?: string;

  /** Check-out date for availability filtering, "YYYY-MM-DD". */
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'checkOut must be YYYY-MM-DD' })
  checkOut?: string;

  /** Party size — only hotels with a room fitting this many guests. */
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  guests?: number;

  @IsOptional()
  @IsIn(['rating', 'name', 'price'])
  sort?: HotelSort;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number;
}
