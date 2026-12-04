import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Booking } from '../../database/entities/booking.entity';
import { Call } from '../../database/entities/call.entity';
import { PooledNumber } from '../../database/entities/pooled-number.entity';
import { Restaurant } from '../../database/entities/restaurant.entity';
import { User } from '../../database/entities/user.entity';
import { AuthModule } from '../auth/auth.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { CallsController } from './calls.controller';
import { CallsService } from './calls.service';
import {
  TELEPHONY_PROVIDER,
  StubTelephonyProvider,
  type TelephonyProvider,
} from './providers/telephony.provider';

@Module({
  imports: [
    AuthModule,
    NotificationsModule,
    TypeOrmModule.forFeature([Call, PooledNumber, Restaurant, User, Booking]),
  ],
  controllers: [CallsController],
  providers: [
    {
      // Stub until a real provider is configured: providerAvailable is
      // false while TELEPHONY_PROVIDER / TELEPHONY_PROVIDER_KEY are empty
      // (blueprint §5 — Exotel account/KYC is Teji's job, not started).
      provide: TELEPHONY_PROVIDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService): TelephonyProvider => {
        const provider = config.get<string>('telephony.provider') ?? '';
        const key = config.get<string>('telephony.providerKey') ?? '';
        return new StubTelephonyProvider(Boolean(provider && key));
      },
    },
    CallsService,
  ],
  exports: [CallsService],
})
export class CallsModule {}
