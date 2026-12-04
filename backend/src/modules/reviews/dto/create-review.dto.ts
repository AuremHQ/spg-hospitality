import { IsArray, IsInt, IsOptional, IsString, IsUrl, Max, MaxLength, Min } from 'class-validator';

export class CreateReviewDto {
  /** 1–5 stars, required. */
  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  text?: string;

  /**
   * Photo URLs only — no upload handling in Phase 4. Stored as-is in the
   * reviews.photos jsonb column.
   */
  @IsOptional()
  @IsArray()
  @IsUrl({}, { each: true })
  photos?: string[];
}
