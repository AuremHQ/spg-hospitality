import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Driver } from '../../database/entities/driver.entity';
import { DriverGuideBooking } from '../../database/entities/driver-guide-booking.entity';
import { Guide } from '../../database/entities/guide.entity';
import { Review } from '../../database/entities/review.entity';
import { TripLocation } from '../../database/entities/trip-location.entity';
import { TripSosEvent } from '../../database/entities/trip-sos-event.entity';
import { AuthModule } from '../auth/auth.module';
import { BookingsModule } from '../bookings/bookings.module';
import { CommissionsModule } from '../commissions/commissions.module';
import { HotelBookingsModule } from '../hotel-bookings/hotel-bookings.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { DriversController } from './drivers.controller';
import { DriversService } from './drivers.service';
import { GuidesController } from './guides.controller';
import { TripsController } from './trips.controller';
import { TripsService } from './trips.service';

@Module({
  imports: [
    // AuthModule provides the JWT strategy the JwtAuthGuard needs.
    AuthModule,
    NotificationsModule,
    CommissionsModule,
    BookingsModule,
    HotelBookingsModule,
    TypeOrmModule.forFeature([
      Driver,
      Guide,
      DriverGuideBooking,
      Review,
      TripLocation,
      TripSosEvent,
    ]),
  ],
  controllers: [DriversController, GuidesController, TripsController],
  providers: [DriversService, TripsService],
  exports: [DriversService, TripsService],
})
export class DriversModule {}
