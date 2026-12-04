import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Booking } from '../../database/entities/booking.entity';
import { OperatingHours } from '../../database/entities/operating-hours.entity';
import { Restaurant } from '../../database/entities/restaurant.entity';
import { RestaurantTable } from '../../database/entities/table.entity';
import { AuthModule } from '../auth/auth.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { BookingsController } from './bookings.controller';
import { BookingsService } from './bookings.service';

@Module({
  imports: [
    // AuthModule provides the JWT strategy the JwtAuthGuard needs.
    AuthModule,
    NotificationsModule,
    TypeOrmModule.forFeature([Booking, Restaurant, RestaurantTable, OperatingHours]),
  ],
  controllers: [BookingsController],
  providers: [BookingsService],
  exports: [BookingsService],
})
export class BookingsModule {}
