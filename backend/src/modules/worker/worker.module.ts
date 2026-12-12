import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import Redis from 'ioredis';
import { Booking } from '../../database/entities/booking.entity';
import { Call } from '../../database/entities/call.entity';
import { Hotel } from '../../database/entities/hotel.entity';
import { HotelBooking } from '../../database/entities/hotel-booking.entity';
import { Notification } from '../../database/entities/notification.entity';
import { Payment } from '../../database/entities/payment.entity';
import { Restaurant } from '../../database/entities/restaurant.entity';
import { User } from '../../database/entities/user.entity';
import { Walkin } from '../../database/entities/walkin.entity';
import { WorkerLog } from '../../database/entities/worker-log.entity';
import { AuthModule } from '../auth/auth.module';
import { BULLMQ_REDIS } from '../auth/tokens';
import { NotificationsModule } from '../notifications/notifications.module';
import { WorkerProcessor, WorkerScheduler } from './worker.processor';
import { WorkerQueue } from './worker.queue';
import { WorkerService } from './worker.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      WorkerLog,
      Booking,
      Walkin,
      Call,
      Payment,
      Restaurant,
      Notification,
      User,
      HotelBooking,
      Hotel,
    ]),
    AuthModule,
    NotificationsModule,
  ],
  providers: [
    WorkerService,
    {
      provide: WorkerQueue,
      inject: [BULLMQ_REDIS],
      useFactory: (redis: Redis | null): WorkerQueue => new WorkerQueue(redis),
    },
    WorkerScheduler,
    WorkerProcessor,
  ],
  exports: [WorkerService, WorkerQueue],
})
export class WorkerModule {}
