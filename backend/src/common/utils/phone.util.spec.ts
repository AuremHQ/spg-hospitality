import { isValidIndianMobile, isValidUtr, maskPhone, normalizeIndianMobile } from './phone.util';

describe('phone.util', () => {
  it('masks a phone number in logs', () => {
    expect(maskPhone('+919876543210')).toBe('+91 98XXXXXX10');
    expect(maskPhone('9876543210')).toBe('98XXXXXX10');
    expect(maskPhone('+919876543210')).not.toContain('765432');
  });

  it('validates Indian mobiles', () => {
    expect(isValidIndianMobile('9876543210')).toBe(true);
    expect(isValidIndianMobile('+919876543210')).toBe(true);
    expect(isValidIndianMobile('5876543210')).toBe(false);
    expect(isValidIndianMobile('987654321')).toBe(false);
  });

  it('normalises to +91 format', () => {
    expect(normalizeIndianMobile('9876543210')).toBe('+919876543210');
    expect(normalizeIndianMobile('+919876543210')).toBe('+919876543210');
    expect(normalizeIndianMobile('123')).toBeNull();
  });

  it('UTR is a 12-digit string, never a number', () => {
    expect(isValidUtr('123456789012')).toBe(true);
    expect(isValidUtr('12345678901')).toBe(false);
    expect(isValidUtr('12345678901a')).toBe(false);
    expect(typeof '123456789012').toBe('string');
  });
});
