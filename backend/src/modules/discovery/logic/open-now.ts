/**
 * "Open now" logic — blueprint §11 OperatingHours + §4 search filters.
 *
 * Rules (all covered by tests/open-now.test.ts):
 * - Hours are rows per day_of_week (0 = Sunday ... 6 = Saturday), each with
 *   open_time / close_time ("HH:MM") and is_closed. Multiple rows per day
 *   are allowed (multi-range days).
 * - A range with close < open crosses midnight (e.g. Dramz 13:00–01:00).
 *   The part after midnight belongs to the NEXT day and is evaluated from
 *   the previous day's rows, so it never leaks past closing.
 * - The closing minute itself still counts as open (a guest arriving at
 *   exactly 01:00 at Dramz is on time; at 01:01 the place is closed).
 *   This matches the Phase 1 acceptance: "At 01:00 IST Dramz shows
 *   'Open now' and Moets shows 'Closed'".
 */
import type { OperatingHoursRow } from './types';

/** "HH:MM" -> minutes since midnight. */
export function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

/**
 * Is the restaurant open at the given day/time?
 * @param rows all OperatingHours rows for the restaurant
 * @param dayOfWeek 0 = Sunday ... 6 = Saturday
 * @param timeMinutes minutes since midnight (0–1439)
 */
export function isOpenNow(
  rows: OperatingHoursRow[],
  dayOfWeek: number,
  timeMinutes: number,
): boolean {
  const today = rows.filter((r) => r.day_of_week === dayOfWeek && !r.is_closed);
  const prevDay = (dayOfWeek + 6) % 7;
  const yesterday = rows.filter((r) => r.day_of_week === prevDay && !r.is_closed);

  // Today's ranges. A cross-midnight range only covers its evening part
  // here (time >= open); its after-midnight part is handled below from
  // yesterday's rows, so a 13:00–01:00 row never makes 00:30 "open" twice.
  for (const r of today) {
    const open = toMinutes(r.open_time);
    const close = toMinutes(r.close_time);
    if (open <= close) {
      if (timeMinutes >= open && timeMinutes <= close) return true;
    } else if (timeMinutes >= open) {
      return true;
    }
  }

  // Yesterday's cross-midnight ranges cover the early hours of today.
  for (const r of yesterday) {
    const open = toMinutes(r.open_time);
    const close = toMinutes(r.close_time);
    if (open > close && timeMinutes <= close) return true;
  }

  return false;
}

export interface ISTDayAndMinutes {
  dayOfWeek: number;
  minutes: number;
}

const WEEKDAY_SHORT: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

/** Derive the IST day-of-week + minutes since midnight from a Date. */
export function getISTDayAndMinutes(date: Date): ISTDayAndMinutes {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const get = (type: string): string => parts.find((p) => p.type === type)?.value ?? '';
  let hour = Number(get('hour'));
  // Some environments report midnight as hour "24" with hour12: false.
  if (hour === 24) hour = 0;
  return {
    dayOfWeek: WEEKDAY_SHORT[get('weekday')] ?? 0,
    minutes: hour * 60 + Number(get('minute')),
  };
}

/** Convenience wrapper: open now at the given instant (interpreted in IST). */
export function isOpenAt(rows: OperatingHoursRow[], date: Date): boolean {
  const { dayOfWeek, minutes } = getISTDayAndMinutes(date);
  return isOpenNow(rows, dayOfWeek, minutes);
}
