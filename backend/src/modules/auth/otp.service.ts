import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import {
  OTP_LOCK_MS,
  OTP_MAX_ATTEMPTS,
  OTP_TTL_MS,
  checkOtp,
  generateOtp,
  newOtpRecord,
  shouldLock,
  type OtpRecord,
} from '../../common/utils/otp.util';
import { maskPhone } from '../../common/utils/phone.util';

/** Storage interface so tests can use an in-memory store. */
export interface OtpStore {
  get(key: string): Promise<OtpRecord | null>;
  set(key: string, record: OtpRecord, ttlMs: number): Promise<void>;
  del(key: string): Promise<void>;
}

export class MemoryOtpStore implements OtpStore {
  private readonly map = new Map<string, OtpRecord>();
  async get(key: string): Promise<OtpRecord | null> {
    return this.map.get(key) ?? null;
  }
  async set(key: string, record: OtpRecord, _ttlMs?: number): Promise<void> {
    this.map.set(key, record);
  }
  async del(key: string): Promise<void> {
    this.map.delete(key);
  }
}

export class RedisOtpStore implements OtpStore {
  constructor(private readonly redis: Redis) {}
  async get(key: string): Promise<OtpRecord | null> {
    const raw = await this.redis.get(key);
    return raw ? (JSON.parse(raw) as OtpRecord) : null;
  }
  async set(key: string, record: OtpRecord, ttlMs: number): Promise<void> {
    await this.redis.set(key, JSON.stringify(record), 'PX', ttlMs);
  }
  async del(key: string): Promise<void> {
    await this.redis.del(key);
  }
}

export type SendOtpResult = { ok: true } | { ok: false; reason: 'locked'; lockedUntil: number };

/**
 * OTP service — 6 digits, 10-min life, 5 tries, 30-min lock (blueprint §16).
 * In production the code is sent by SMS (stub until Phase 4 provider);
 * in development the code is logged masked-free only via the debug flag.
 * The code itself is NEVER logged.
 */
@Injectable()
export class OtpService {
  private readonly logger = new Logger(OtpService.name);
  private readonly pepper: string;

  constructor(
    private readonly store: OtpStore,
    configService: ConfigService,
  ) {
    this.pepper = configService.get<string>('app.otpPepper') ?? 'change-me-in-production';
  }

  async sendOtp(phone: string): Promise<SendOtpResult> {
    const key = `otp:${phone}`;
    const existing = await this.store.get(key);
    const now = Date.now();
    if (existing?.lockedUntil && now < existing.lockedUntil) {
      return { ok: false, reason: 'locked', lockedUntil: existing.lockedUntil };
    }
    const code = generateOtp();
    const record = newOtpRecord(code, this.pepper, now);
    // Keep the record alive through the lock window so the lock is enforced.
    await this.store.set(key, record, OTP_TTL_MS + OTP_LOCK_MS);
    // SMS provider is a stub in Phase 0 (real provider in Phase 4).
    this.logger.log(`OTP send requested for ${maskPhone(phone)} (SMS stub — no real SMS sent)`);
    if (process.env.OTP_DEBUG_LOG === 'true') {
      this.logger.debug(`[DEV ONLY] OTP for ${maskPhone(phone)}: ${code}`);
    }
    return { ok: true };
  }

  async verifyOtp(
    phone: string,
    code: string,
  ): Promise<
    | { ok: true }
    | { ok: false; reason: 'expired' | 'locked' | 'wrong' | 'not_found'; attemptsLeft: number }
  > {
    const key = `otp:${phone}`;
    const record = await this.store.get(key);
    if (!record) return { ok: false, reason: 'not_found', attemptsLeft: 0 };
    const result = checkOtp(record, code, this.pepper);
    if (!result.ok) {
      if (result.reason === 'locked') {
        // Persist the lock (5th wrong attempt reports locked but the record
        // itself has no lockedUntil yet — without this the lock would not stick).
        if (!record.lockedUntil) {
          await this.store.set(
            key,
            { ...record, attempts: OTP_MAX_ATTEMPTS, lockedUntil: Date.now() + OTP_LOCK_MS },
            OTP_LOCK_MS,
          );
        }
        return result;
      }
      if (result.reason === 'wrong') {
        const updated: OtpRecord = { ...record, attempts: record.attempts + 1 };
        if (shouldLock(record)) {
          updated.lockedUntil = Date.now() + OTP_LOCK_MS;
          await this.store.set(key, updated, OTP_LOCK_MS);
          return { ok: false, reason: 'locked', attemptsLeft: 0 };
        }
        await this.store.set(key, updated, OTP_TTL_MS + OTP_LOCK_MS);
      }
      return result;
    }
    await this.store.del(key);
    return { ok: true };
  }
}
