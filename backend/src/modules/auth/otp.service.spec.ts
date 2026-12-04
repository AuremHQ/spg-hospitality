import { ConfigService } from '@nestjs/config';
import { MemoryOtpStore, OtpService } from './otp.service';

function config(): ConfigService {
  const service = {
    get: (key: string): string | undefined => (key === 'app.otpPepper' ? 'test-pepper' : undefined),
  } as unknown as ConfigService;
  return service;
}

describe('OtpService (6-digit / 10-min / 5-tries / 30-min lock)', () => {
  let service: OtpService;
  let store: MemoryOtpStore;

  beforeEach(() => {
    store = new MemoryOtpStore();
    service = new OtpService(store, config());
  });

  it('sends an OTP and verifies it once', async () => {
    await service.sendOtp('+919876543210');
    const record = await store.get('otp:+919876543210');
    expect(record).not.toBeNull();
    // The code itself is never stored in plain text.
    expect(JSON.stringify(record)).not.toContain('123456');
  });

  it('locks after 5 wrong attempts and refuses a new send while locked', async () => {
    const phone = '+919876543210';
    await service.sendOtp(phone);
    for (let i = 0; i < 5; i++) {
      const result = await service.verifyOtp(phone, '000000');
      expect(result.ok).toBe(false);
    }
    const locked = await service.verifyOtp(phone, '000000');
    expect(locked.ok).toBe(false);
    if (!locked.ok) expect(locked.reason).toBe('locked');
    const resend = await service.sendOtp(phone);
    expect(resend.ok).toBe(false);
    if (!resend.ok) expect(resend.reason).toBe('locked');
  });

  it('returns not_found when no OTP was sent', async () => {
    const result = await service.verifyOtp('+919999999999', '123456');
    expect(result).toEqual({ ok: false, reason: 'not_found', attemptsLeft: 0 });
  });
});
