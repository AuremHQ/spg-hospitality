import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Hotel } from '../../database/entities/hotel.entity';
import { HotelBooking } from '../../database/entities/hotel-booking.entity';
import { Room } from '../../database/entities/room.entity';
import { RoomAvailability } from '../../database/entities/room-availability.entity';
import { AuthModule } from '../auth/auth.module';
import { HotelsModule } from '../hotels/hotels.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { HotelBookingsController } from './hotel-bookings.controller';
import { HotelBookingsService } from './hotel-bookings.service';

@Module({
  imports: [
    AuthModule,
    NotificationsModule,
    HotelsModule,
    TypeOrmModule.forFeature([HotelBooking, Hotel, Room, RoomAvailability]),
  ],
  controllers: [HotelBookingsController],
  providers: [HotelBookingsService],
  exports: [HotelBookingsService],
})
export class HotelBookingsModule {}
