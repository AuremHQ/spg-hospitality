/**
 * PII discipline: phone numbers are NEVER logged unmasked, and UTR is
 * stored as a 12-char string, never a number (blueprint §11/§13).
 */

/** +91 98XXXXXX21 — keep country code + first 2 + last 2 digits. */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 6) return '******';
  const cc = digits.length > 10 ? `+${digits.slice(0, digits.length - 10)} ` : '';
  const local = digits.slice(-10);
  return `${cc}${local.slice(0, 2)}XXXXXX${local.slice(-2)}`;
}

/** Validates an Indian mobile number (10 digits, starts 6–9), with or without +91. */
export function isValidIndianMobile(phone: string): boolean {
  const digits = phone.replace(/\D/g, '');
  const local = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
  return /^[6-9]\d{9}$/.test(local);
}

/** Normalises to +91XXXXXXXXXX. Returns null when invalid. */
export function normalizeIndianMobile(phone: string): string | null {
  if (!isValidIndianMobile(phone)) return null;
  const digits = phone.replace(/\D/g, '');
  const local = digits.length === 12 ? digits.slice(2) : digits;
  return `+91${local}`;
}

/** UTR: exactly 12 digits, kept as a string — never parse as a number. */
export function isValidUtr(utr: string): boolean {
  return /^\d{12}$/.test(utr);
}
