/** Date/time helpers — all times are Asia/Kolkata (blueprint §18). */
export const IST_TIMEZONE = 'Asia/Kolkata';

export function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60 * 1000);
}

export function addHours(date: Date, hours: number): Date {
  return addMinutes(date, hours * 60);
}

/** 'YYYY-MM-DD' in IST. */
export function istDateString(date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/** 'HH:mm' (24 h) in IST. */
export function istTimeString(date = new Date()): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

/**
 * Is a restaurant open now? Handles cross-midnight ranges (e.g. 13:00–01:00)
 * and multiple ranges per day. open/close are 'HH:mm' strings.
 */
export function isOpenNow(
  ranges: Array<{ openTime: string | null; closeTime: string | null; isClosed: boolean }>,
  now = new Date(),
): boolean {
  const nowMinutes = minutesOfDay(istTimeString(now));
  for (const range of ranges) {
    if (range.isClosed || !range.openTime || !range.closeTime) continue;
    const open = minutesOfDay(range.openTime);
    const close = minutesOfDay(range.closeTime);
    // Close time is inclusive: "open till 1 AM" means open at 1 AM
    // (plan Phase 1 acceptance: Dramz shows "Open now" at 01:00 IST).
    if (close > open) {
      if (nowMinutes >= open && nowMinutes <= close) return true;
    } else {
      // Cross-midnight: open today, closes after midnight.
      if (nowMinutes >= open || nowMinutes <= close) return true;
    }
  }
  return false;
}

function minutesOfDay(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

/** Validates a 'HH:mm' time-slot string. */
export function isValidTimeSlot(slot: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(slot);
}

/** Validates a 'YYYY-MM-DD' date string. */
export function isValidDateString(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}
