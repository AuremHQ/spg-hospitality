import { IsString, MaxLength } from 'class-validator';

export class ReplyReviewDto {
  /** The restaurant's public reply to the review. */
  @IsString()
  @MaxLength(2000)
  reply!: string;
}
