import { IsUUID } from 'class-validator';
import { CreateReviewDto } from './create-review.dto';

/** A hotel review names the completed stay it is about (one review per booking, §8). */
export class CreateHotelReviewDto extends CreateReviewDto {
  @IsUUID()
  hotelBookingId!: string;
}
