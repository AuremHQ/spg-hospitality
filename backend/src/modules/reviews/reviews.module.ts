import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Booking } from '../../database/entities/booking.entity';
import { Hotel } from '../../database/entities/hotel.entity';
import { HotelBooking } from '../../database/entities/hotel-booking.entity';
import { Restaurant } from '../../database/entities/restaurant.entity';
import { Review } from '../../database/entities/review.entity';
import { AuthModule } from '../auth/auth.module';
import { HotelReviewsController } from './hotel-reviews.controller';
import { ReviewsController } from './reviews.controller';
import { ReviewsService } from './reviews.service';

@Module({
  imports: [
    AuthModule,
    TypeOrmModule.forFeature([Review, Restaurant, Booking, Hotel, HotelBooking]),
  ],
  controllers: [ReviewsController, HotelReviewsController],
  providers: [ReviewsService],
  exports: [ReviewsService],
})
export class ReviewsModule {}
