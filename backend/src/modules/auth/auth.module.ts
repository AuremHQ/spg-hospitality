import { Module } from '@nestjs/common';
import type { StringValue } from 'ms';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { TypeOrmModule } from '@nestjs/typeorm';
import Redis from 'ioredis';
import { User } from '../../database/entities/user.entity';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtStrategy } from './jwt.strategy';
import { MemoryOtpStore, OtpService, RedisOtpStore, type OtpStore } from './otp.service';
import { MemoryTokenStore, RedisTokenStore, type TokenStore } from './token-store';
import { OTP_STORE, BULLMQ_REDIS, REDIS_CLIENT, TOKEN_STORE } from './tokens';

@Module({
  imports: [
    TypeOrmModule.forFeature([User]),
    PassportModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('app.jwtSecret'),
        signOptions: {
          expiresIn: (config.get<string>('app.jwtExpiresIn') ?? '15m') as StringValue,
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    {
      provide: REDIS_CLIENT,
      inject: [ConfigService],
      useFactory: (config: ConfigService): Redis | null => {
        const url = config.get<string>('app.redisUrl') ?? '';
        if (!url) return null;
        return new Redis(url, { maxRetriesPerRequest: 2, lazyConnect: true });
      },
    },
    {
      // BullMQ needs maxRetriesPerRequest: null — see tokens.ts.
      provide: BULLMQ_REDIS,
      inject: [ConfigService],
      useFactory: (config: ConfigService): Redis | null => {
        const url = config.get<string>('app.redisUrl') ?? '';
        if (!url) return null;
        return new Redis(url, { maxRetriesPerRequest: null, lazyConnect: true });
      },
    },
    {
      provide: OTP_STORE,
      inject: [REDIS_CLIENT],
      useFactory: (redis: Redis | null): OtpStore =>
        redis ? new RedisOtpStore(redis) : new MemoryOtpStore(),
    },
    {
      provide: TOKEN_STORE,
      inject: [REDIS_CLIENT],
      useFactory: (redis: Redis | null): TokenStore =>
        redis ? new RedisTokenStore(redis) : new MemoryTokenStore(),
    },
    {
      provide: OtpService,
      inject: [OTP_STORE, ConfigService],
      useFactory: (store: OtpStore, config: ConfigService): OtpService =>
        new OtpService(store, config),
    },
    AuthService,
    JwtStrategy,
  ],
  exports: [AuthService, OtpService, JwtModule, TOKEN_STORE, OTP_STORE, REDIS_CLIENT, BULLMQ_REDIS],
})
export class AuthModule {}
