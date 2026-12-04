/**
 * Pure hotel pricing + cancellation-policy helpers (blueprint §8, §11).
 * No database access — every rule here is unit-tested on its own.
 */

/**
 * GST / tax rate on a hotel stay.
 *
 * ⚠️ TEJI MUST SET THIS RATE: it is 0 until he picks the real GST rate.
 * Do NOT invent a GST % here — with TAX_RATE = 0 the taxes line is
 * always ₹0 and the total is just nights × rate × rooms. When Teji sets
 * the rate (e.g. 0.12 for 12%), change this one constant; the taxes line
 * and the total follow automatically.
 */
export const TAX_RATE = 0;

/** Longest single stay the app accepts (abuse guard, not a hotel rule). */
export const MAX_NIGHTS = 90;

export interface StayPrice {
  /** Nights in [check_in, check_out). */
  nights: number;
  /** Sum of the nightly rate for every night, × rooms, before tax. */
  subtotal: number;
  /** Tax on the subtotal at TAX_RATE (₹0 while TAX_RATE is 0). */
  taxes: number;
  /** What the customer pays: subtotal + taxes. Frozen on the booking. */
  totalPrice: number;
}

export interface CancellationPolicy {
  /** Free cancellation while this many days (or more) remain before check-in. */
  freeUntilDaysBefore?: number;
  /** % of the total refunded when cancelling inside the free window. */
  partialRefundPercent?: number;
  /** No refund at all when fewer than this many days remain before check-in. */
  noRefundAfterDaysBefore?: number;
}

export type CancellationOutcome = 'free' | 'partial' | 'no-refund';

export interface CancellationResult {
  outcome: CancellationOutcome;
  /** Refund % of the total price (100 for free, 0 for no-refund). */
  refundPercent: number;
  policy: CancellationPolicy;
}

/** "YYYY-MM-DD" shape check (no calendar validity — the Date parse does that). */
export function isValidDateString(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/** Every date in [checkIn, checkOut) — the nights the guest pays for. */
export function datesBetween(checkIn: string, checkOut: string): string[] {
  if (!isValidDateString(checkIn) || !isValidDateString(checkOut)) {
    throw new Error('check-in and check-out must be YYYY-MM-DD');
  }
  const start = new Date(`${checkIn}T00:00:00Z`).getTime();
  const end = new Date(`${checkOut}T00:00:00Z`).getTime();
  if (end <= start) {
    throw new Error('check-out must be after check-in');
  }
  const nights = Math.round((end - start) / 86_400_000);
  if (nights > MAX_NIGHTS) {
    throw new Error(`A stay is at most ${MAX_NIGHTS} nights`);
  }
  const dates: string[] = [];
  for (let i = 0; i < nights; i++) {
    dates.push(new Date(start + i * 86_400_000).toISOString().slice(0, 10));
  }
  return dates;
}

/**
 * Total price for a stay: one nightly rate per night (the per-date price
 * when the hotel set one, else the room's base price), × rooms, + taxes
 * as a separate line. Whole rupees — rates are integers.
 */
export function computeStayPrice(dailyRates: number[], rooms: number): StayPrice {
  if (rooms < 1) throw new Error('rooms must be at least 1');
  if (dailyRates.length === 0) throw new Error('a stay is at least 1 night');
  if (dailyRates.some((r) => !Number.isFinite(r) || r < 0)) {
    throw new Error('nightly rates must be non-negative numbers');
  }
  const nights = dailyRates.length;
  const subtotal = dailyRates.reduce((sum, rate) => sum + rate, 0) * rooms;
  const taxes = Math.round(subtotal * TAX_RATE);
  return { nights, subtotal, taxes, totalPrice: subtotal + taxes };
}

/** Read a hotel's cancellation policy out of its policies jsonb. */
export function parseCancellationPolicy(policies: unknown): CancellationPolicy {
  if (!policies || typeof policies !== 'object') return {};
  const root = policies as Record<string, unknown>;
  const source =
    root['cancellation'] && typeof root['cancellation'] === 'object'
      ? (root['cancellation'] as Record<string, unknown>)
      : root;
  const readNumber = (key: string): number | undefined => {
    const value = source[key];
    return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined;
  };
  return {
    freeUntilDaysBefore: readNumber('freeUntilDaysBefore'),
    partialRefundPercent: readNumber('partialRefundPercent'),
    noRefundAfterDaysBefore: readNumber('noRefundAfterDaysBefore'),
  };
}

/**
 * What cancelling now means under the hotel's policy. No policy stored
 * at all → free cancellation (the hotel never set a rule, so the guest
 * is not charged for cancelling). `now` is injectable for tests.
 */
export function cancellationOutcome(
  policy: CancellationPolicy,
  checkIn: string,
  now: Date = new Date(),
): CancellationResult {
  const checkInMs = new Date(`${checkIn}T00:00:00Z`).getTime();
  const daysBefore = Math.floor((checkInMs - now.getTime()) / 86_400_000);
  if (policy.freeUntilDaysBefore !== undefined && daysBefore >= policy.freeUntilDaysBefore) {
    return { outcome: 'free', refundPercent: 100, policy };
  }
  if (policy.noRefundAfterDaysBefore !== undefined && daysBefore < policy.noRefundAfterDaysBefore) {
    return { outcome: 'no-refund', refundPercent: 0, policy };
  }
  if (policy.partialRefundPercent !== undefined) {
    return {
      outcome: 'partial',
      refundPercent: Math.min(100, policy.partialRefundPercent),
      policy,
    };
  }
  return { outcome: 'free', refundPercent: 100, policy };
}

/**
 * Human-readable cancellation policy line for booking payloads (app +
 * admin display extras). Null when the hotel stored no rule at all —
 * the app/admin show their own "confirm with the hotel" fallback.
 * Merge fix (Phase 5): the app reads `cancellationPolicy` as a plain
 * string on bookings, while the hotel detail carries the structured
 * object — this formats the object into that string.
 */
export function formatCancellationPolicy(policy: CancellationPolicy): string | null {
  const parts: string[] = [];
  if (policy.freeUntilDaysBefore !== undefined) {
    const n = policy.freeUntilDaysBefore;
    parts.push(`Free cancellation up to ${n} day${n === 1 ? '' : 's'} before check-in`);
  }
  if (policy.partialRefundPercent !== undefined) {
    parts.push(`Partial refund ${policy.partialRefundPercent}% after that`);
  }
  if (policy.noRefundAfterDaysBefore !== undefined) {
    const n = policy.noRefundAfterDaysBefore;
    parts.push(`No refund within ${n} day${n === 1 ? '' : 's'} of check-in`);
  }
  return parts.length > 0 ? parts.join('. ') + '.' : null;
}
