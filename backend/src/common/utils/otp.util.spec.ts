import {
  OTP_LOCK_MS,
  OTP_MAX_ATTEMPTS,
  checkOtp,
  generateOtp,
  hashOtp,
  newOtpRecord,
  shouldLock,
} from './otp.util';

const PEPPER = 'test-pepper';

describe('otp.util', () => {
  it('generates a 6-digit code', () => {
    expect(generateOtp()).toMatch(/^\d{6}$/);
  });

  it('accepts the correct code within its life', () => {
    const record = newOtpRecord('123456', PEPPER, 1000);
    expect(checkOtp(record, '123456', PEPPER, 2000)).toEqual({ ok: true });
  });

  it('rejects a wrong code and reports attempts left', () => {
    const record = newOtpRecord('123456', PEPPER, 1000);
    const result = checkOtp(record, '000000', PEPPER, 2000);
    expect(result).toEqual({ ok: false, reason: 'wrong', attemptsLeft: OTP_MAX_ATTEMPTS - 1 });
  });

  it('expires after 10 minutes', () => {
    const record = newOtpRecord('123456', PEPPER, 1000);
    const result = checkOtp(record, '123456', PEPPER, 1000 + 10 * 60 * 1000 + 1);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe('expired');
  });

  it('locks after 5 wrong tries for 30 minutes', () => {
    const record = newOtpRecord('123456', PEPPER, 1000);
    record.attempts = 4;
    expect(shouldLock(record)).toBe(true);
    const locked: typeof record = { ...record, lockedUntil: 2000 + OTP_LOCK_MS };
    const result = checkOtp(locked, '123456', PEPPER, 3000);
    expect(result).toEqual({ ok: false, reason: 'locked', attemptsLeft: 0 });
  });

  it('hashes deterministically with the pepper and differently without it', () => {
    expect(hashOtp('123456', PEPPER)).toBe(hashOtp('123456', PEPPER));
    expect(hashOtp('123456', PEPPER)).not.toBe(hashOtp('123456', 'other-pepper'));
    expect(hashOtp('123456', PEPPER)).not.toContain('123456');
  });
});
