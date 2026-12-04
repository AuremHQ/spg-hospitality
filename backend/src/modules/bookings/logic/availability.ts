/**
 * Booking availability + validation logic — blueprint §4, §11, §18.
 *
 * Pure functions only (no DB, no Nest): the service owns persistence, these
 * functions own the rules, and the unit tests pin them.
 *
 * Time slots are "HH:MM" 24-hour start times (e.g. "19:00"). The blueprint
 * never fixes a slot length, so slots are generated hourly — see
 * SLOT_MINUTES below.
 */
import { toMinutes } from '../../discovery/logic/open-now';
import type { OperatingHoursRow } from '../../discovery/logic/types';

/**
 * Large-group warning threshold (blueprint §4: "Guest count shows a warning
 * for large groups above a set threshold (threshold set by super admin)").
 * Placeholder — super-admin setting lands with admin.settings.service;
 * 8 is NOT blueprint data.
 */
export const LARGE_GROUP_THRESHOLD = 8;

/** Slot length in minutes — placeholder; the blueprint fixes no slot length. */
export const SLOT_MINUTES = 60;

/** A time slot is a 24-hour "HH:MM" start time. */
export const TIME_SLOT_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export interface TableSummary {
  id: string;
  seats: number;
  area: string;
  walkinHold: boolean;
  status: string;
}

export interface ChannelFields {
  driverId?: string;
  guideId?: string;
  companyId?: string;
  guestName?: string;
  guestPhone?: string;
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** "YYYY-MM-DD" shape check (does not check the calendar — see isPastDate). */
export function isValidDateString(date: string): boolean {
  if (!DATE_PATTERN.test(date)) return false;
  const d = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === date;
}

/** Today's date as "YYYY-MM-DD" in IST (Asia/Kolkata — the app's timezone). */
export function todayIST(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (type: string): string => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** True when the date is before today (IST). Assumes a valid date string. */
export function isPastDate(date: string, today: string = todayIST()): boolean {
  return date < today;
}

/** True when the slot is a "HH:MM" 24-hour start time. */
export function isValidTimeSlot(slot: string): boolean {
  return TIME_SLOT_PATTERN.test(slot);
}

/** Minutes since midnight -> "HH:MM". */
function minutesToSlot(minutes: number): string {
  const hh = String(Math.floor(minutes / 60)).padStart(2, '0');
  const mm = String(minutes % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

/**
 * Bookable slot start times for one day, from the restaurant's operating
 * hours. A range with close < open crosses midnight (e.g. Dramz 13:00–01:00):
 * its evening part belongs to this day, its after-midnight part belongs to
 * the NEXT day and is evaluated from the PREVIOUS day's rows here, so a
 * 00:00 slot on Tuesday comes from Monday's 13:00–01:00 row.
 * The closing minute itself is never a slot start (a slot starting at close
 * has nowhere to go).
 */
export function generateSlotsForDay(
  rows: OperatingHoursRow[],
  dayOfWeek: number,
  slotMinutes: number = SLOT_MINUTES,
): string[] {
  const slots = new Set<string>();
  const today = rows.filter((r) => r.day_of_week === dayOfWeek && !r.is_closed);
  const prevDay = (dayOfWeek + 6) % 7;
  const yesterday = rows.filter((r) => r.day_of_week === prevDay && !r.is_closed);

  for (const r of today) {
    const open = toMinutes(r.open_time);
    const close = toMinutes(r.close_time);
    if (open <= close) {
      for (let t = open; t + slotMinutes <= close; t += slotMinutes) {
        slots.add(minutesToSlot(t));
      }
    } else {
      // Cross-midnight: this day's evening part only.
      for (let t = open; t + slotMinutes <= 24 * 60; t += slotMinutes) {
        slots.add(minutesToSlot(t));
      }
    }
  }

  // Yesterday's cross-midnight ranges cover the early hours of today.
  for (const r of yesterday) {
    const open = toMinutes(r.open_time);
    const close = toMinutes(r.close_time);
    if (open > close) {
      for (let t = 0; t + slotMinutes <= close; t += slotMinutes) {
        slots.add(minutesToSlot(t));
      }
    }
  }

  return [...slots].sort();
}

/** True when a slot start falls inside the restaurant's hours for that day. */
export function isSlotWithinHours(
  rows: OperatingHoursRow[],
  dayOfWeek: number,
  slot: string,
): boolean {
  return generateSlotsForDay(rows, dayOfWeek).includes(slot);
}

/**
 * Pick one whole table for a party (blueprint §11: "Tables are atomic at
 * launch — a table is booked as a whole"). Smallest table that fits wins, so
 * a party of 2 does not take the 8-seater. Tables held for walk-ins, tables
 * whose status is not 'free', and tables already booked for this slot are
 * never picked. An area preference, when given, is a hard filter.
 */
export function pickTable(
  tables: TableSummary[],
  bookedTableIds: Set<string>,
  partySize: number,
  areaPreference?: string,
): TableSummary | null {
  const candidates = tables
    .filter((t) => t.status === 'free')
    .filter((t) => !t.walkinHold)
    .filter((t) => !bookedTableIds.has(t.id))
    .filter((t) => t.seats >= partySize)
    .filter((t) => !areaPreference || t.area === areaPreference)
    .sort((a, b) => a.seats - b.seats || a.id.localeCompare(b.id));
  return candidates[0] ?? null;
}

/** Free tables for a slot = total minus booked minus held (blueprint §18). */
export function freeTableCount(tables: TableSummary[], bookedTableIds: Set<string>): number {
  return tables.filter((t) => t.status === 'free' && !t.walkinHold && !bookedTableIds.has(t.id))
    .length;
}

/**
 * Booking-channel rules (blueprint §3, 4 channels). Returns an error message
 * or null when the channel fields are consistent. Driver/guide/company
 * bookings are always "book for guest", so guest name + phone are required.
 */
export function validateChannel(channel: string, fields: ChannelFields): string | null {
  const needsGuest = channel !== 'direct';
  if (needsGuest && (!fields.guestName || !fields.guestPhone)) {
    return 'Guest name and phone are required when booking for a guest';
  }
  if (channel === 'with_driver' && !fields.driverId) {
    return 'driverId is required for the with_driver channel';
  }
  if (channel === 'with_guide' && !fields.guideId) {
    return 'guideId is required for the with_guide channel';
  }
  if (channel === 'company' && !fields.companyId) {
    return 'companyId is required for the company channel';
  }
  return null;
}

/**
 * Price snapshot at booking time (blueprint §11 booked_price, §18: "The price
 * captured at booking time is frozen on the booking record"). GROUP pays the
 * group rate when the restaurant set one; FIT pays the restaurant's
 * price_for_two. Null when unknown — NEVER invent a price (seed dish/menu
 * prices are null placeholders).
 */
export function computeBookedPrice(
  bookingType: string,
  groupRate: number | undefined,
  priceForTwo: number | null | undefined,
): number | null {
  if (bookingType === 'GROUP') return groupRate ?? null;
  return priceForTwo ?? null;
}

/** True when the party is large enough for the §4 large-group warning. */
export function isLargeGroup(partySize: number): boolean {
  return partySize >= LARGE_GROUP_THRESHOLD;
}
