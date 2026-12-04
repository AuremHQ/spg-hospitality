import { createHash, randomInt } from 'crypto';

/** OTP rules — blueprint §16/§23: 6 digits, 10-min life, 5 tries, 30-min lock. */
export const OTP_LENGTH = 6;
export const OTP_TTL_MS = 10 * 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_LOCK_MS = 30 * 60 * 1000;

export function generateOtp(): string {
  return String(randomInt(0, 1_000_000)).padStart(OTP_LENGTH, '0');
}

export function hashOtp(otp: string, pepper: string): string {
  return createHash('sha256').update(`${pepper}:${otp}`).digest('hex');
}

export interface OtpRecord {
  codeHash: string;
  attempts: number;
  expiresAt: number;
  lockedUntil: number | null;
}

export function newOtpRecord(otp: string, pepper: string, now = Date.now()): OtpRecord {
  return {
    codeHash: hashOtp(otp, pepper),
    attempts: 0,
    expiresAt: now + OTP_TTL_MS,
    lockedUntil: null,
  };
}

export type OtpCheckResult =
  { ok: true } | { ok: false; reason: 'expired' | 'locked' | 'wrong'; attemptsLeft: number };

export function checkOtp(
  record: OtpRecord,
  otp: string,
  pepper: string,
  now = Date.now(),
): OtpCheckResult {
  if (record.lockedUntil !== null && now < record.lockedUntil) {
    return { ok: false, reason: 'locked', attemptsLeft: 0 };
  }
  if (now > record.expiresAt) {
    return { ok: false, reason: 'expired', attemptsLeft: 0 };
  }
  if (hashOtp(otp, pepper) !== record.codeHash) {
    const attempts = record.attempts + 1;
    if (attempts >= OTP_MAX_ATTEMPTS) {
      return { ok: false, reason: 'locked', attemptsLeft: 0 };
    }
    return { ok: false, reason: 'wrong', attemptsLeft: OTP_MAX_ATTEMPTS - attempts };
  }
  return { ok: true };
}

/** True when the record must be locked after this failed attempt. */
export function shouldLock(record: OtpRecord): boolean {
  return record.attempts + 1 >= OTP_MAX_ATTEMPTS;
}
