import { MiddlewareConsumer, Module, NestModule, RequestMethod } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import configuration from './config/configuration';
import databaseConfig from './config/database.config';
import redisConfig from './config/redis.config';
import storageConfig from './config/storage.config';
import telephonyConfig from './config/telephony.config';
import whatsappConfig from './config/whatsapp.config';
import { AuthModule } from './modules/auth/auth.module';
import { AuditModule } from './modules/audit/audit.module';
import { BookingsModule } from './modules/bookings/bookings.module';
import { CallsModule } from './modules/calls/calls.module';
import { CommissionsModule } from './modules/commissions/commissions.module';
import { DiscoveryModule } from './modules/discovery/discovery.module';
import { DriversModule } from './modules/drivers/drivers.module';
import { HotelBookingsModule } from './modules/hotel-bookings/hotel-bookings.module';
import { HotelsModule } from './modules/hotels/hotels.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { UsersModule } from './modules/users/users.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { WorkerModule } from './modules/worker/worker.module';
import { HealthModule } from './modules/health/health.module';
import { ReviewsModule } from './modules/reviews/reviews.module';
import { WalkinsModule } from './modules/walkins/walkins.module';
import { OffersModule } from './modules/offers/offers.module';
import { LoyaltyModule } from './modules/loyalty/loyalty.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { ReportsModule } from './modules/reports/reports.module';
import { DisputesModule } from './modules/disputes/disputes.module';
import { HandicraftsModule } from './modules/handicrafts/handicrafts.module';
import {
  OtpRateLimitMiddleware,
  RateLimitMiddleware,
} from './common/middleware/rate-limit.middleware';
import * as entities from './database/entities';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [
        configuration,
        databaseConfig,
        redisConfig,
        storageConfig,
        telephonyConfig,
        whatsappConfig,
      ],
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        url: config.getOrThrow<string>('app.databaseUrl'),
        ssl: config.get<boolean>('database.ssl') ? { rejectUnauthorized: false } : false,
        entities: Object.values(entities),
        migrations: [`${__dirname}/database/migrations/*.js`],
        migrationsRun: false,
        synchronize: false,
        logging: config.get<string>('app.env') === 'development' ? ['error'] : false,
      }),
    }),
    AuthModule,
    UsersModule,
    NotificationsModule,
    WorkerModule,
    AuditModule,
    HealthModule,
    DiscoveryModule,
    BookingsModule,
    PaymentsModule,
    CallsModule,
    CommissionsModule,
    ReviewsModule,
    WalkinsModule,
    HotelsModule,
    HotelBookingsModule,
    DriversModule,
    OffersModule,
    LoyaltyModule,
    AnalyticsModule,
    ReportsModule,
    DisputesModule,
    HandicraftsModule,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    // Route paths here exclude the global /api/v1 prefix.
    consumer.apply(RateLimitMiddleware).forRoutes({ path: '*', method: RequestMethod.ALL });
    consumer
      .apply(OtpRateLimitMiddleware)
      .forRoutes({ path: 'auth/send-otp', method: RequestMethod.POST });
  }
}
