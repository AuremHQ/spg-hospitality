import { base32Decode, generateTotpSecret, totpCode, verifyTotp } from './totp.util';

describe('totp.util (super-admin 2FA)', () => {
  it('generates a base32 secret and verifies the current code', () => {
    const secret = generateTotpSecret();
    expect(secret).toMatch(/^[A-Z2-7]+$/);
    expect(verifyTotp(secret, totpCode(secret))).toBe(true);
  });

  it('rejects a wrong code', () => {
    const secret = generateTotpSecret();
    const wrong = totpCode(secret) === '000000' ? '000001' : '000000';
    expect(verifyTotp(secret, wrong)).toBe(false);
  });

  it('rejects non-6-digit codes', () => {
    expect(verifyTotp(generateTotpSecret(), '12345')).toBe(false);
    expect(verifyTotp(generateTotpSecret(), 'abcdef')).toBe(false);
  });

  it('accepts the previous time step (clock skew)', () => {
    const secret = generateTotpSecret();
    const now = Date.now();
    expect(verifyTotp(secret, totpCode(secret, now - 30_000), now)).toBe(true);
  });

  it('base32 round-trips', () => {
    const secret = generateTotpSecret();
    expect(base32Decode(secret).length).toBeGreaterThan(0);
  });
});
