/**
 * Pure display helpers for the admin panel. No I/O, no React —
 * covered by the node:test checks in /tmp (no test runner is configured
 * for the admin app; see the Lane 3 report).
 */

import type {
  AnalyticsOverview,
  CallLog,
  DataHealth,
  DisputeView,
  DriverGuideRow,
  HotelBooking,
  LicenceExpiry,
  LicenceType,
  ListMeta,
  OperatingHour,
  PaginatedList,
  Payment,
  PaymentSummary,
  Restaurant,
  Review,
  RoomAvailability,
  SecurityAudit,
  SecurityCheckItem,
  Walkin,
  WalkinStatus,
} from './types';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function dayName(dayOfWeek: number): string {
  return DAY_NAMES[dayOfWeek] ?? `Day ${dayOfWeek}`;
}

/** "12:00–23:00", "13:00–01:00" (cross-midnight stays as stored). */
export function formatHoursRange(hour: OperatingHour): string {
  if (hour.isClosed) return 'Closed';
  return `${hour.openTime}–${hour.closeTime}`;
}

/**
 * One-line summary, e.g. "Mon–Sun 12:00–23:00" or
 * "Mon–Fri 12:00–23:00 · Sat–Sun 13:00–01:00 · Closed: —".
 * Consecutive days with identical hours are grouped. Returns a neutral
 * note when the server did not include hours in the response.
 */
export function formatHoursSummary(hours?: OperatingHour[]): string {
  if (!hours || hours.length === 0) return 'Hours not included in this response';
  const sorted = [...hours].sort((a, b) => a.dayOfWeek - b.dayOfWeek);
  const groups: { days: number[]; label: string }[] = [];
  for (const hour of sorted) {
    const label = formatHoursRange(hour);
    const last = groups[groups.length - 1];
    const prevDay = last?.days[last.days.length - 1];
    if (last && last.label === label && prevDay !== undefined && hour.dayOfWeek === prevDay + 1) {
      last.days.push(hour.dayOfWeek);
    } else {
      groups.push({ days: [hour.dayOfWeek], label });
    }
  }
  return groups
    .map(({ days, label }) => {
      const first = dayName(days[0]);
      const lastDay = dayName(days[days.length - 1]);
      const range = days.length === 1 ? first : `${first}–${lastDay}`;
      return `${range} ${label}`;
    })
    .join(' · ');
}

/** "₹2,000 for two" — null means not set (never invent a price). */
export function formatPriceForTwo(price: number | null | undefined): string {
  if (price === null || price === undefined) return 'Price for two not set';
  return `₹${price.toLocaleString('en-IN')} for two`;
}

/** "₹450" — null means the price is a placeholder, not set yet. */
export function formatPrice(price: number | null | undefined): string {
  if (price === null || price === undefined) return 'Price not set';
  return `₹${price.toLocaleString('en-IN')}`;
}

export function formatRating(rating: string | number | null | undefined): string {
  if (rating === null || rating === undefined || rating === '') return 'No rating';
  return `★ ${rating}`;
}

/** "2026-12-04" in local time — the date the bookings tabs compare against. */
export function isoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function todayIsoDate(): string {
  return isoDate(new Date());
}

/** "YYYY-MM-DD" shifted by n days (n may be negative). */
export function addDaysIso(iso: string, days: number): string {
  const [year, month, day] = iso.split('-').map(Number);
  const shifted = new Date(year, month - 1, day + days);
  return isoDate(shifted);
}

/** "Fri, 4 Dec 2026" — falls back to the raw value when it is not a date. */
export function formatDateLong(iso: string | null | undefined): string {
  if (!iso) return 'Date not set';
  const [year, month, day] = iso.split('-').map(Number);
  if (!year || !month || !day) return iso;
  return new Date(year, month - 1, day).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** "10%" — null means no rate is configured (never invent a rate). */
export function formatCommissionRate(rate: number | null | undefined): string {
  if (rate === null || rate === undefined) return 'Not set yet';
  return `${rate}%`;
}

/**
 * Daily totals from a payment list (blueprint §10): recorded = sum of
 * all payments recorded that day; confirmed = sum of payments the
 * restaurant confirmed received; remaining = recorded − confirmed
 * (pending + disputed — money recorded but not yet confirmed).
 */
export function summarizePayments(payments: Payment[]): PaymentSummary {
  let recordedTotal = 0;
  let confirmedTotal = 0;
  let confirmedCount = 0;
  let pendingCount = 0;
  let disputedCount = 0;
  for (const payment of payments) {
    const amount = payment.amount ?? 0;
    recordedTotal += amount;
    if (payment.status === 'confirmed') {
      confirmedTotal += amount;
      confirmedCount += 1;
    } else if (payment.status === 'pending') {
      pendingCount += 1;
    } else if (payment.status === 'disputed') {
      disputedCount += 1;
    }
  }
  return {
    recordedTotal,
    confirmedTotal,
    remainingTotal: recordedTotal - confirmedTotal,
    recordedCount: payments.length,
    confirmedCount,
    pendingCount,
    disputedCount,
  };
}

/** "4 Dec 2026, 19:32" — falls back to the raw value when it is not a date. */
export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return 'Time not recorded';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

/** "3m 24s", "45s", "1h 5m" — null means the duration was not recorded. */
export function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) return 'Duration not recorded';
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  if (minutes < 60) return rest === 0 ? `${minutes}m` : `${minutes}m ${rest}s`;
  const hours = Math.floor(minutes / 60);
  const restMinutes = minutes % 60;
  return restMinutes === 0 ? `${hours}h` : `${hours}h ${restMinutes}m`;
}

/** The 12-digit UPI reference, as recorded — "Not provided" when missing.
 * The UTR is a record to check against the bank statement, not proof of
 * payment by itself (blueprint §6). */
export function formatUtr(utr: string | null | undefined): string {
  if (!utr) return 'UTR not provided';
  return utr;
}

/**
 * Pooled numbers are Indian virtual numbers: optional leading +, then
 * 10–15 digits. Spaces and dashes are ignored. Booking and support
 * numbers must differ — they never mix (blueprint §5).
 */
export function isValidPooledNumber(value: string): boolean {
  const digits = value.replace(/[\s-]/g, '');
  return /^\+?\d{10,15}$/.test(digits);
}

/** Normalise a pooled number for sending: strip spaces and dashes. */
export function normalisePooledNumber(value: string): string {
  return value.replace(/[\s-]/g, '');
}

// ---------------------------------------------------------------------------
// Phase 4 — reviews, walk-ins, audit (blueprint §4, §5, §10, §14, §20).
// Pure helpers: no I/O, no React — covered by the node:test checks in
// /tmp (no test runner is configured for the admin app).
// ---------------------------------------------------------------------------

/**
 * Parse a list payload into { items, meta }, accepting BOTH wire
 * shapes the backend actually returns (Phase 3 lesson — check every
 * wire shape field-by-field):
 *   - paginated: { items: [...], meta: { page, limit, total, totalPages } }
 *     (public discovery proves this shape; §20 requires pagination)
 *   - bare array: [...] (what the Phase 1–3 admin lists return in data)
 * Anything else yields an empty list with a synthesised meta — the UI
 * shows "no items", never crashes on an unexpected shape.
 */
export function parsePaginated<T>(data: unknown): PaginatedList<T> {
  if (Array.isArray(data)) {
    return {
      items: data as T[],
      meta: { page: 1, limit: data.length, total: data.length, totalPages: 1 },
    };
  }
  if (typeof data === 'object' && data !== null) {
    const obj = data as { items?: unknown; meta?: unknown };
    if (Array.isArray(obj.items)) {
      const meta = obj.meta as Partial<ListMeta> | undefined;
      const total = typeof meta?.total === 'number' ? meta.total : obj.items.length;
      const limit = typeof meta?.limit === 'number' && meta.limit > 0 ? meta.limit : Math.max(1, obj.items.length);
      return {
        items: obj.items as T[],
        meta: {
          page: typeof meta?.page === 'number' && meta.page > 0 ? meta.page : 1,
          limit,
          total,
          totalPages:
            typeof meta?.totalPages === 'number' && meta.totalPages > 0
              ? meta.totalPages
              : Math.max(1, Math.ceil(total / limit)),
        },
      };
    }
  }
  return { items: [], meta: { page: 1, limit: 0, total: 0, totalPages: 1 } };
}

/** Calls whose start (or creation) date is the given "YYYY-MM-DD". */
export function filterCallsByDate(calls: CallLog[], dateIso: string): CallLog[] {
  if (!dateIso) return calls;
  return calls.filter((call) => (call.startTime ?? call.createdAt ?? '').startsWith(dateIso));
}

/** Average rating across reviews, null when there are none to average. */
export function averageRating(reviews: Review[]): number | null {
  if (reviews.length === 0) return null;
  const sum = reviews.reduce((total, review) => total + (review.rating || 0), 0);
  return Math.round((sum / reviews.length) * 10) / 10;
}

/** "4.2 ★ (12 reviews)" — "No reviews yet" when there are none. */
export function formatAverageRating(reviews: Review[]): string {
  const average = averageRating(reviews);
  if (average === null) return 'No reviews yet';
  return `${average} ★ (${reviews.length} review${reviews.length === 1 ? '' : 's'})`;
}

/** "5 ★" stars, clamped to 1–5; 0/invalid shows "Rating not recorded". */
export function formatStars(rating: number | null | undefined): string {
  if (rating === null || rating === undefined || !Number.isFinite(rating) || rating < 1) {
    return 'Rating not recorded';
  }
  const stars = Math.max(1, Math.min(5, Math.round(rating)));
  return `${'★'.repeat(stars)}${'☆'.repeat(5 - stars)} (${rating})`;
}

export const WALKIN_STATUS_LABELS: Record<WalkinStatus, string> = {
  waiting: 'Waiting',
  called: 'Called',
  ready: 'Table ready',
  seated: 'Seated',
  left: 'Left',
  expired: 'Expired',
};

export function walkinStatusLabel(status: WalkinStatus): string {
  return WALKIN_STATUS_LABELS[status] ?? status;
}

/** Still on the live queue: waiting, called, or table-ready. */
export function isActiveWalkin(walkin: Walkin): boolean {
  return walkin.status === 'waiting' || walkin.status === 'called' || walkin.status === 'ready';
}

/** Queue order is the waitlist number, lowest first. */
export function sortWalkins(walkins: Walkin[]): Walkin[] {
  return [...walkins].sort((a, b) => a.waitlistNumber - b.waitlistNumber);
}

/** "about 15 min" — "Not estimated" when the server did not set one. */
export function formatEstimatedWait(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined) return 'Wait not estimated';
  if (minutes <= 0) return 'No wait';
  return `about ${minutes} min`;
}

/**
 * Minutes left on the table-ready countdown. The countdown runs from
 * `calledAt` for `countdownMinutes` (default 10 — the worker config
 * value when Lane 2 exposes it; the blueprint §20.1 waitlist_release
 * job releases the table when it hits zero). Returns null when the
 * party has not been called yet (no countdown running) and 0 once the
 * countdown has expired (the table is released by the worker).
 */
export function tableReadyMinutesLeft(
  walkin: Walkin,
  countdownMinutes: number,
  nowMs: number = Date.now(),
): number | null {
  if (!walkin.calledAt) return null;
  const calledMs = new Date(walkin.calledAt).getTime();
  if (Number.isNaN(calledMs)) return null;
  const elapsedMinutes = (nowMs - calledMs) / 60000;
  return Math.max(0, Math.ceil(countdownMinutes - elapsedMinutes));
}

/** "Table ready — 7 min left" / "Table-ready time expired" / "" (not called). */
export function tableReadyCountdownText(
  walkin: Walkin,
  countdownMinutes: number,
  nowMs: number = Date.now(),
): string {
  const left = tableReadyMinutesLeft(walkin, countdownMinutes, nowMs);
  if (left === null) return '';
  if (left === 0) return 'Table-ready time expired — the worker releases the table';
  return `Table ready — ${left} min left to arrive`;
}

/**
 * Whole days from today until an expiry date ("YYYY-MM-DD" or ISO).
 * Negative = already expired. Null when the date is missing/unparseable.
 */
export function daysUntilExpiry(expiry: string | null | undefined, todayIso?: string): number | null {
  if (!expiry) return null;
  const datePart = expiry.slice(0, 10);
  const [year, month, day] = datePart.split('-').map(Number);
  if (!year || !month || !day) return null;
  const today = todayIso ?? todayIsoDate();
  const [ty, tm, td] = today.split('-').map(Number);
  const expiryMs = Date.UTC(year, month - 1, day);
  const todayMs = Date.UTC(ty, tm - 1, td);
  return Math.round((expiryMs - todayMs) / 86400000);
}

/**
 * Licence expiries from restaurant records (entity fssai_expiry /
 * liquor_expiry). Only rows with a recorded expiry are returned,
 * soonest first. `withinDays` narrows to licences expiring within N
 * days (or already expired); omit it for the full list.
 */
export function licenceExpiries(restaurants: Restaurant[], withinDays?: number): LicenceExpiry[] {
  const today = todayIsoDate();
  const rows: LicenceExpiry[] = [];
  for (const restaurant of restaurants) {
    const entries: { type: LicenceType; no?: string | null; expiry?: string | null }[] = [
      { type: 'FSSAI', no: restaurant.fssaiLicenceNo, expiry: restaurant.fssaiExpiry },
      { type: 'Liquor', no: restaurant.liquorLicenceNo, expiry: restaurant.liquorExpiry },
    ];
    for (const entry of entries) {
      if (!entry.expiry) continue;
      const days = daysUntilExpiry(entry.expiry, today);
      if (days === null) continue;
      if (withinDays !== undefined && days > withinDays) continue;
      rows.push({
        restaurantId: restaurant.id,
        restaurantName: restaurant.name,
        licenceType: entry.type,
        licenceNo: entry.no ?? null,
        expiry: entry.expiry.slice(0, 10),
      });
    }
  }
  rows.sort((a, b) => (daysUntilExpiry(a.expiry, today) ?? 0) - (daysUntilExpiry(b.expiry, today) ?? 0));
  return rows;
}

/**
 * Recording-retention note for the call log (§5: recordings are kept
 * for a fixed period, then deleted automatically; the period itself is
 * an open question — §16 Q4). Shows the configured value when the
 * audit endpoint reports it, otherwise the honest fallback.
 */
export function retentionNote(retentionDays: number | null | undefined): string {
  if (retentionDays === null || retentionDays === undefined) {
    return 'Recordings are kept per retention policy, then deleted automatically.';
  }
  return `Recordings are kept for ${retentionDays} days, then deleted automatically.`;
}

/** "27 of 27 routes guarded" (+ a failed count when routes lack a guard). */
export function summarizeSecurity(audit: SecurityAudit): string {
  const missing = audit.missingGuard.length;
  const parts = [`${audit.guardedCount} of ${audit.routeCount} routes guarded`];
  if (missing > 0) parts.push(`${missing} without a guard`);
  return parts.join(' · ');
}

// ---------------------------------------------------------------------------
// Phase 5 — hotels (blueprint §8, §11, §19). Pure helpers: no I/O, no
// React — covered by the node:test checks in /tmp (no test runner is
// configured for the admin app; see the Lane 3 report).
// ---------------------------------------------------------------------------

/** "4 ★" — "Star rating not set" when the hotel has none. */
export function formatStarRating(starRating: number | null | undefined): string {
  if (starRating === null || starRating === undefined || !Number.isFinite(starRating)) {
    return 'Star rating not set';
  }
  return `${starRating} ★`;
}

/**
 * Amenities as a comma list. The entity stores them as jsonb, so the
 * list may arrive as plain strings ("Wi-Fi") or as objects with a
 * name/label — both are accepted; anything else is skipped, never
 * crashed on. Empty/missing = "Amenities not listed".
 */
export function formatAmenities(amenities: unknown): string {
  if (!Array.isArray(amenities)) return 'Amenities not listed';
  const names: string[] = [];
  for (const item of amenities) {
    if (typeof item === 'string' && item.trim()) names.push(item.trim());
    else if (typeof item === 'object' && item !== null) {
      const record = item as { name?: unknown; label?: unknown };
      const name = typeof record.name === 'string' ? record.name : record.label;
      if (typeof name === 'string' && name.trim()) names.push(name.trim());
    }
  }
  return names.length > 0 ? names.join(', ') : 'Amenities not listed';
}

/**
 * Policies as "key: value" pairs joined with " · ". The entity stores
 * them as jsonb (an object, e.g. { idRequired: true, pets: "No" }).
 * Empty/missing = "Policies not listed".
 */
export function formatPolicies(policies: unknown): string {
  if (typeof policies !== 'object' || policies === null || Array.isArray(policies)) {
    return 'Policies not listed';
  }
  const parts: string[] = [];
  for (const [key, value] of Object.entries(policies as Record<string, unknown>)) {
    if (value === null || value === undefined || value === '') continue;
    parts.push(`${key}: ${typeof value === 'string' ? value : String(value)}`);
  }
  return parts.length > 0 ? parts.join(' · ') : 'Policies not listed';
}

/**
 * Whole nights between check-in and check-out ("YYYY-MM-DD" dates).
 * Null when either date is missing/unparseable or check-out is not
 * after check-in — the UI shows "Nights not calculable" then, never
 * a made-up number.
 */
export function nightsBetween(checkIn: string | null | undefined, checkOut: string | null | undefined): number | null {
  if (!checkIn || !checkOut) return null;
  const [inYear, inMonth, inDay] = checkIn.slice(0, 10).split('-').map(Number);
  const [outYear, outMonth, outDay] = checkOut.slice(0, 10).split('-').map(Number);
  if (!inYear || !inMonth || !inDay || !outYear || !outMonth || !outDay) return null;
  const nights = Math.round(
    (Date.UTC(outYear, outMonth - 1, outDay) - Date.UTC(inYear, inMonth - 1, inDay)) / 86400000,
  );
  return nights > 0 ? nights : null;
}

/** "3 nights" / "1 night" — "Nights not calculable" when invalid. */
export function formatNights(checkIn: string | null | undefined, checkOut: string | null | undefined): string {
  const nights = nightsBetween(checkIn, checkOut);
  if (nights === null) return 'Nights not calculable';
  return `${nights} night${nights === 1 ? '' : 's'}`;
}

/** "14:00" — "Check-in time not set" when the hotel has none. */
export function formatCheckInOutTime(time: string | null | undefined, label: 'Check-in' | 'Check-out'): string {
  if (!time) return `${label} time not set`;
  return time;
}

/** A hotel booking is "in house" on a date when check-in <= date < check-out. */
export function isStayingOnDate(checkIn: string, checkOut: string, dateIso: string): boolean {
  return checkIn <= dateIso && dateIso < checkOut;
}

/** Hotel bookings sorted by check-in, then check-out, then guest name. */
export function sortHotelBookings(bookings: HotelBooking[]): HotelBooking[] {
  return [...bookings].sort((a, b) =>
    `${a.checkIn} ${a.checkOut} ${a.customerName ?? a.guestName ?? ''}`.localeCompare(
      `${b.checkIn} ${b.checkOut} ${b.customerName ?? b.guestName ?? ''}`,
    ),
  );
}

/**
 * Availability rows sorted by date. Rows for the same date are kept
 * in the order returned (the latest set wins on the server).
 */
export function sortAvailability(rows: RoomAvailability[]): RoomAvailability[] {
  return [...rows].sort((a, b) => a.date.localeCompare(b.date));
}

/** "Blocked" when no rooms are free that date, otherwise "3 free". */
export function formatRoomsFree(roomsFree: number | null | undefined): string {
  if (roomsFree === null || roomsFree === undefined) return 'Availability not set';
  if (roomsFree <= 0) return 'Blocked';
  return `${roomsFree} free`;
}

/**
 * Split a textarea's photo URLs (one per line) into an array, dropping
 * blank lines. Sent as the room's photos array.
 */
export function parsePhotoUrls(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

/** A photo URL the panel may render: a non-empty string starting with http(s) or /. */
export function isRenderablePhotoUrl(value: unknown): value is string {
  return typeof value === 'string' && (value.startsWith('http://') || value.startsWith('https://') || value.startsWith('/'));
}


export function securityCheckLabel(check: SecurityCheckItem): string {
  switch (check.status) {
    case 'pass':
      return 'Passed';
    case 'fail':
      return 'Failed';
    case 'manual':
      return 'Needs a human check';
    default:
      return 'Unknown';
  }
}

/**
 * Display checks derived from the raw security inventory (merge fix,
 * Phase 4 — the endpoint returns routes, not pass/fail items):
 * one "all routes guarded" check, one failing check per unguarded
 * route, and info checks for the rate-limiting + JWT configuration
 * the endpoint reports.
 */
export function securityCheckItems(audit: SecurityAudit): SecurityCheckItem[] {
  const items: SecurityCheckItem[] = [
    {
      id: 'routes-guarded',
      name: 'All routes guarded',
      status: audit.missingGuard.length === 0 ? 'pass' : 'fail',
      detail:
        audit.missingGuard.length === 0
          ? `${audit.guardedCount} of ${audit.routeCount} routes have an auth guard`
          : `${audit.missingGuard.length} route(s) have no auth guard`,
    },
  ];
  for (const route of audit.missingGuard) {
    items.push({
      id: `unguarded-${route.method}-${route.path}`,
      name: `${route.method} ${route.path}`,
      status: 'fail',
      detail: 'No auth guard on this route',
    });
  }
  items.push({
    id: 'rate-limiting',
    name: 'Rate limiting configured',
    status: 'pass',
    detail: audit.rateLimiting.bookingCreate,
  });
  items.push({
    id: 'jwt-expiry',
    name: 'JWT expiry configured',
    status: 'pass',
    detail: `Access ${audit.jwt.accessExpiresIn}, refresh ${audit.jwt.refreshExpiresIn}`,
  });
  return items;
}

/** Data-health counts as "label: value" lines, in the order returned. */
export function dataHealthLines(health: DataHealth): { label: string; value: number }[] {
  return Object.entries(health.checks).map(([label, check]) => ({
    label,
    value: check.count,
  }));
}

/** Total orphan rows across all data-health checks. */
export function dataHealthTotal(health: DataHealth): number {
  return Object.values(health.checks).reduce((sum, check) => sum + check.count, 0);
}

// ---------------------------------------------------------------------------
// Phase 6 — advanced admin (blueprint §4, §7, §9, §14 items 11–13).
// Pure helpers: no I/O, no React — covered by the node:test checks in
// /tmp/spg-admin-phase6-check (no test runner is configured for the
// admin app; see the Lane 4 report).
// ---------------------------------------------------------------------------

import type {
  AnalyticsSummary,
  ChannelDelivery,
  Commission,
  HandicraftStore,
  NotificationBudgets,
  NotificationChannel,
  NotificationTemplate,
  Offer,
  Remittance,
  ReportRow,
  VerifiedPerson,
  VerificationStatus,
} from './types';

/** Verification queue state, derived from the row (see types.ts). */
export function verificationStatusOf(person: VerifiedPerson): VerificationStatus {
  if (person.verificationStatus) return person.verificationStatus;
  return person.idVerified ? 'verified' : 'pending';
}

/**
 * Mask a phone the backend's way: +91 98XXXXXX10 — country code +
 * first 2 + last 2 digits. The super-admin driver/guide list arrives
 * unmasked, so the panel masks before display (phones are never shown
 * in full, blueprint §9).
 */
export function maskPhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 6) return '******';
  const cc = digits.length > 10 ? `+${digits.slice(0, digits.length - 10)} ` : '';
  const local = digits.slice(-10);
  return `${cc}${local.slice(0, 2)}XXXXXX${local.slice(-2)}`;
}

/**
 * Map a raw driver/guide row (GET /drivers?scope=all or
 * /guides?scope=all) to the queue's VerifiedPerson: phone masked,
 * verification status derived — 'rejected' is a suspended profile,
 * 'verified' is idVerified, anything else is pending.
 */
export function profileRowToVerifiedPerson(
  row: DriverGuideRow,
  kind: 'driver' | 'guide',
): VerifiedPerson {
  const verificationStatus: VerificationStatus =
    row.status === 'suspended' ? 'rejected' : row.idVerified ? 'verified' : 'pending';
  return {
    id: row.id,
    kind,
    name: row.name,
    photoUrl: row.photoUrl ?? null,
    phoneMasked: maskPhone(row.phone),
    vehicleMake: row.vehicleMake ?? null,
    vehicleModel: row.vehicleModel ?? null,
    vehicleNumber: row.vehicleNumber ?? null,
    licenceNumber: row.licenceNumber ?? null,
    licenceExpiry: row.licenceExpiry ?? null,
    insuranceExpiry: row.insuranceExpiry ?? null,
    languages: row.languages ?? null,
    areas: row.areas ?? null,
    rate: row.rate ?? null,
    idVerified: row.idVerified ?? false,
    backgroundCheck: row.backgroundCheck ?? null,
    rating: row.rating ?? null,
    tripsCompleted: row.tripsCompleted ?? null,
    status: row.status ?? null,
    verificationStatus,
    rejectionReason: row.verificationNote ?? null,
    createdAt: row.createdAt,
  };
}

/** Pending verification first, then by name — the queue order. */
export function sortVerificationQueue(people: VerifiedPerson[]): VerifiedPerson[] {
  const rank = (person: VerifiedPerson): number =>
    verificationStatusOf(person) === 'pending' ? 0 : verificationStatusOf(person) === 'verified' ? 1 : 2;
  return [...people].sort(
    (a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name),
  );
}

export type InsuranceState = 'valid' | 'expiring-soon' | 'lapsed' | 'not-recorded';

/**
 * Insurance state for a driver (§7: lapsed insurance blocks new
 * trips). "Expiring soon" is 30 days or fewer. Null/unparseable =
 * not recorded — never treated as lapsed on missing data.
 */
export function insuranceState(expiry: string | null | undefined, todayIso?: string): InsuranceState {
  if (!expiry) return 'not-recorded';
  const days = daysUntilExpiry(expiry, todayIso);
  if (days === null) return 'not-recorded';
  if (days < 0) return 'lapsed';
  if (days <= 30) return 'expiring-soon';
  return 'valid';
}

/** A driver whose insurance lapsed is blocked from new trips (§7). */
export function isBlockedFromTrips(person: VerifiedPerson, todayIso?: string): boolean {
  if (person.kind !== 'driver') return false;
  return insuranceState(person.insuranceExpiry, todayIso) === 'lapsed';
}

/** "Blocked from new trips — insurance lapsed 12 Dec 2026" / "Insurance valid until …". */
export function insuranceStateText(expiry: string | null | undefined, todayIso?: string): string {
  const state = insuranceState(expiry, todayIso);
  if (state === 'not-recorded' || !expiry) return 'Insurance expiry not recorded';
  const days = daysUntilExpiry(expiry, todayIso) ?? 0;
  const date = expiry.slice(0, 10);
  if (state === 'lapsed') return `Insurance lapsed ${date} — blocked from new trips`;
  if (state === 'expiring-soon') return `Insurance expires ${date} (${days} day${days === 1 ? '' : 's'} left)`;
  return `Insurance valid until ${date}`;
}

/** Sum of amounts, skipping nulls (never inventing a value). */
export function sumNullable(values: (number | null | undefined)[]): number {
  return values.reduce<number>((total, value) => total + (value ?? 0), 0);
}

/** "YYYY-MM" period of an ISO date/datetime — the remittance period key. */
export function periodKeyOf(value: string | null | undefined): string | null {
  if (!value) return null;
  const part = value.slice(0, 7);
  return /^\d{4}-\d{2}$/.test(part) ? part : null;
}

/**
 * Per-period remittance totals (Model A, §7): grouped by the month of
 * `remittedAt` (falling back to `createdAt`), one row per period with
 * due / approved / received sums. The remittance period (weekly /
 * monthly) is still an open question (§16 Q3, default weekly) — the
 * monthly grouping here is only a display grouping, never the rule
 * for when a remittance is due.
 */
export interface RemittancePeriodTotal {
  period: string; // "YYYY-MM"
  dueTotal: number;
  approvedTotal: number;
  receivedTotal: number;
  count: number;
}

export function remittanceTotalsByPeriod(remittances: Remittance[]): RemittancePeriodTotal[] {
  const byPeriod = new Map<string, RemittancePeriodTotal>();
  for (const remittance of remittances) {
    const period = periodKeyOf(remittance.remittedAt ?? remittance.createdAt) ?? 'no date';
    const row = byPeriod.get(period) ?? { period, dueTotal: 0, approvedTotal: 0, receivedTotal: 0, count: 0 };
    const amount = remittance.amount ?? 0;
    if (remittance.status === 'due') row.dueTotal += amount;
    else if (remittance.status === 'approved') row.approvedTotal += amount;
    else if (remittance.status === 'received') row.receivedTotal += amount;
    row.count += 1;
    byPeriod.set(period, row);
  }
  return [...byPeriod.values()].sort((a, b) => a.period.localeCompare(b.period));
}

/**
 * Overdue remittance (§7, §14 item 11): a remittance still 'due' whose
 * remittance is older than the remittance period (default 7 days —
 * the weekly default while §16 Q3 is open). `remittedAt` set but still
 * 'due' means the driver/guide remitted and SPG has not approved it
 * yet — the clock runs from the remittance date then. Null when the
 * dates are missing (never flag on missing data).
 */
export function isRemittanceOverdue(
  remittance: Remittance,
  periodDays = 7,
  todayIso?: string,
): boolean {
  if (remittance.status !== 'due') return false;
  const from = remittance.remittedAt ?? remittance.createdAt;
  if (!from) return false;
  const days = daysUntilExpiry(from.slice(0, 10), todayIso);
  if (days === null) return false;
  return -days > periodDays;
}

/**
 * Payments per restaurant per day (§14 item 11 reports). Groups the
 * payments recorded in the range by restaurant + calendar date
 * (recordedAt's date part — the date string is displayed as-is, never
 * re-parsed through a local-time Date constructor). Average bill is
 * the mean of CONFIRMED payments only; null when nothing was
 * confirmed that day.
 */
export function aggregatePaymentsReport(payments: Payment[], from: string, to: string): ReportRow[] {
  const byKey = new Map<string, ReportRow>();
  for (const payment of payments) {
    const date = (payment.recordedAt ?? payment.createdAt ?? '').slice(0, 10);
    if (!date || date < from || date > to) continue;
    const key = `${date}|${payment.restaurantId}`;
    const row = byKey.get(key) ?? {
      date,
      restaurantId: payment.restaurantId,
      restaurantName: payment.restaurantName ?? 'Restaurant not recorded',
      recordedTotal: 0,
      confirmedTotal: 0,
      paymentCount: 0,
      averageBill: null,
      methodSplit: {},
      disputedCount: 0,
      disputedTotal: 0,
    };
    const amount = payment.amount ?? 0;
    row.recordedTotal += amount;
    row.paymentCount += 1;
    const method = payment.method ?? 'Not recorded';
    row.methodSplit[method] = (row.methodSplit[method] ?? 0) + 1;
    if (payment.status === 'confirmed') row.confirmedTotal += amount;
    if (payment.status === 'disputed') {
      row.disputedCount += 1;
      row.disputedTotal += amount;
    }
    byKey.set(key, row);
  }
  const rows = [...byKey.values()];
  for (const row of rows) {
    const confirmed = payments.filter(
      (p) =>
        p.status === 'confirmed' &&
        p.restaurantId === row.restaurantId &&
        (p.recordedAt ?? p.createdAt ?? '').slice(0, 10) === row.date,
    );
    row.averageBill =
      confirmed.length === 0
        ? null
        : Math.round((sumNullable(confirmed.map((p) => p.amount)) / confirmed.length) * 100) / 100;
  }
  rows.sort((a, b) => `${a.date} ${a.restaurantName}`.localeCompare(`${b.date} ${b.restaurantName}`));
  return rows;
}

/** "₹1,250" — "No confirmed payments" when the average is null. */
export function formatAverageBill(average: number | null | undefined): string {
  if (average === null || average === undefined) return 'No confirmed payments';
  return formatPrice(average);
}

/** "UPI: 12 · Not recorded: 1" — "No payments" when the split is empty. */
export function formatMethodSplit(split: Record<string, number>): string {
  const entries = Object.entries(split);
  if (entries.length === 0) return 'No payments';
  return entries
    .sort((a, b) => b[1] - a[1])
    .map(([method, count]) => `${method}: ${count}`)
    .join(' · ');
}

/** Disputed payments only, newest recorded first. */
export function disputedPayments(payments: Payment[]): Payment[] {
  return payments
    .filter((payment) => payment.status === 'disputed')
    .sort((a, b) => (b.recordedAt ?? b.createdAt ?? '').localeCompare(a.recordedAt ?? a.createdAt ?? ''));
}

/**
 * Dispute views whose payment was recorded in the range (inclusive,
 * by calendar date). The server list has no date filter, so the panel
 * filters client-side; a view with no recorded date is always kept.
 */
export function disputeViewsInRange(views: DisputeView[], from: string, to: string): DisputeView[] {
  return views.filter((view) => {
    const recorded = (view.payment.recordedAt ?? view.payment.createdAt ?? '').slice(0, 10);
    if (!recorded) return true;
    return recorded >= from && recorded <= to;
  });
}

/**
 * Delivery rate for one channel (0–100, one decimal). Null when
 * nothing was sent — never 0% on missing data.
 */
export function deliveryRate(channel: ChannelDelivery): number | null {
  if (channel.deliveryRate !== null && channel.deliveryRate !== undefined) return channel.deliveryRate;
  if (channel.sent <= 0) return null;
  return Math.round((channel.delivered / channel.sent) * 1000) / 10;
}

/** "98.5% delivered (197 of 200 sent, 3 failed)" / "No messages sent". */
export function formatDeliveryRate(channel: ChannelDelivery): string {
  const rate = deliveryRate(channel);
  if (rate === null) return `${channel.channel}: no messages sent`;
  return `${channel.channel}: ${rate}% delivered (${channel.delivered} of ${channel.sent} sent, ${channel.failed} failed)`;
}

/**
 * Occupancy % = booked room-nights / available room-nights × 100.
 * Null when there are no available room-nights (never divide by zero).
 */
export function occupancyPct(bookedRoomNights: number | null | undefined, availableRoomNights: number | null | undefined): number | null {
  if (!availableRoomNights || availableRoomNights <= 0) return null;
  return Math.round(((bookedRoomNights ?? 0) / availableRoomNights) * 1000) / 10;
}

/** Whole days in a "YYYY-MM-DD" range, inclusive. Null when invalid. */
export function daysInRange(from: string, to: string): number | null {
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  if (!fy || !fm || !fd || !ty || !tm || !td) return null;
  const days = Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86400000) + 1;
  return days > 0 ? days : null;
}

/**
 * Flatten the server's nested analytics overview (GET
 * /admin/analytics/overview) into the panel's flat AnalyticsSummary.
 * Honest nulls where the server reports less than the summary asks
 * for: revenueRecorded (confirmed-only on the server), room-nights
 * (the server counts tables/rooms with a booking, not nights), and
 * per-channel notification delivery (the server reports one aggregate
 * rate). Occupancy is the combined tables+rooms booked rate, 0–100.
 */
export function analyticsOverviewToSummary(
  overview: AnalyticsOverview,
  from: string,
  to: string,
  restaurantId?: string | null,
): AnalyticsSummary {
  const totalTables = overview.occupancy?.tables?.total ?? 0;
  const bookedTables = overview.occupancy?.tables?.booked ?? 0;
  const totalRooms = overview.occupancy?.rooms?.total ?? 0;
  const bookedRooms = overview.occupancy?.rooms?.booked ?? 0;
  const total = totalTables + totalRooms;
  const booked = bookedTables + bookedRooms;
  return {
    from,
    to,
    restaurantId: restaurantId ?? null,
    bookings: overview.bookings?.total ?? null,
    bookingsConfirmed: overview.bookings?.byStatus?.confirmed ?? null,
    bookingsCancelled: overview.bookings?.byStatus?.cancelled ?? null,
    revenueRecorded: null,
    revenueConfirmed: overview.revenue?.totalConfirmed ?? null,
    occupancyPct: total === 0 ? null : Math.round((booked / total) * 100),
    roomNightsBooked: null,
    roomNightsAvailable: null,
    callsTotal: overview.calls?.total ?? null,
    callsConnected: overview.calls?.byOutcome?.connected ?? null,
    callsMissed: overview.calls?.byOutcome?.missed ?? null,
    notifications: null,
  };
}

/** Client-side analytics from the lists the panel can already fetch
 * (fallback when the Lane 2 analytics endpoint is not available yet).
 * Revenue is confirmed payments only; occupancy needs the room-nights
 * the caller computed from hotel bookings + rooms. */
export function analyticsFromLists(input: {
  bookings: { status: string }[];
  payments: Payment[];
  calls: { outcome: string }[];
  roomNightsBooked?: number | null;
  roomNightsAvailable?: number | null;
  from: string;
  to: string;
  restaurantId?: string | null;
  restaurantName?: string | null;
}): AnalyticsSummary {
  const confirmedPayments = input.payments.filter((p) => p.status === 'confirmed');
  return {
    from: input.from,
    to: input.to,
    restaurantId: input.restaurantId ?? null,
    restaurantName: input.restaurantName ?? null,
    bookings: input.bookings.length,
    bookingsConfirmed: input.bookings.filter((b) => b.status === 'confirmed').length,
    bookingsCancelled: input.bookings.filter((b) => b.status === 'cancelled').length,
    revenueRecorded: sumNullable(input.payments.map((p) => p.amount)),
    revenueConfirmed: sumNullable(confirmedPayments.map((p) => p.amount)),
    occupancyPct: occupancyPct(input.roomNightsBooked, input.roomNightsAvailable),
    roomNightsBooked: input.roomNightsBooked ?? null,
    roomNightsAvailable: input.roomNightsAvailable ?? null,
    callsTotal: input.calls.length,
    callsConnected: input.calls.filter((c) => c.outcome === 'connected').length,
    callsMissed: input.calls.filter((c) => c.outcome === 'missed').length,
    notifications: null,
  };
}

/** "{name}" placeholders in a template text, in order, de-duplicated. */
export function templatePlaceholders(text: string): string[] {
  const found: string[] = [];
  for (const match of text.matchAll(/\{(\w+)\}/g)) {
    if (!found.includes(match[1])) found.push(match[1]);
  }
  return found;
}

/** Budget use % for one channel (0–100+). Null when no cap is set. */
export function budgetUsagePct(used: number | null | undefined, cap: number | null | undefined): number | null {
  if (cap === null || cap === undefined || cap <= 0) return null;
  return Math.round(((used ?? 0) / cap) * 1000) / 10;
}

/** §9 alert rule: at 80% used the app falls back to push + email. */
export function isBudgetNearLimit(used: number | null | undefined, cap: number | null | undefined): boolean {
  const pct = budgetUsagePct(used, cap);
  return pct !== null && pct >= 80;
}

/** "₹1,800 of ₹2,000 (90%)" / "No monthly budget set" when uncapped. */
export function formatBudgetUsage(used: number | null | undefined, cap: number | null | undefined): string {
  const pct = budgetUsagePct(used, cap);
  if (pct === null) return 'No monthly budget set';
  return `${formatPrice(used ?? 0)} of ${formatPrice(cap)} (${pct}%)`;
}

/** Per-channel budget rows for the templates screen, in §9 order. */
export function budgetRows(budgets: NotificationBudgets): {
  channel: NotificationChannel;
  label: string;
  used: number | null;
  cap: number | null;
}[] {
  return [
    { channel: 'whatsapp', label: 'WhatsApp', used: budgets.whatsappUsed ?? null, cap: budgets.whatsappMonthly },
    { channel: 'sms', label: 'SMS', used: budgets.smsUsed ?? null, cap: budgets.smsMonthly },
    { channel: 'push', label: 'Push', used: budgets.pushUsed ?? null, cap: budgets.pushMonthly ?? null },
    { channel: 'email', label: 'Email', used: budgets.emailUsed ?? null, cap: budgets.emailMonthly ?? null },
  ];
}

/** An offer has expired when its valid-to date is before today. */
export function offerIsExpired(offer: Offer, todayIso?: string): boolean {
  const today = todayIso ?? todayIsoDate();
  return offer.validTo < today;
}

/** Active + in date = live; active + past valid-to = expired; inactive = expired by admin. */
export function offerDisplayStatus(offer: Offer, todayIso?: string): 'live' | 'expired' | 'inactive' {
  if (offer.status !== 'active') return 'inactive';
  return offerIsExpired(offer, todayIso) ? 'expired' : 'live';
}

/** "20% off" / "₹200 off" / "Happy hour" / "Prebook" — the value as stored. */
export function offerValueText(offer: Offer): string {
  const value = typeof offer.value === 'string' ? Number(offer.value) : offer.value;
  if (offer.type === 'flat_pct') return `${value}% off`;
  if (offer.type === 'flat_amt') return `${formatPrice(Number.isFinite(value) ? value : null)} off`;
  if (offer.type === 'happy_hour') return `Happy hour — ${formatPrice(Number.isFinite(value) ? value : null)}`;
  return `Prebook — ${formatPrice(Number.isFinite(value) ? value : null)}`;
}

/** Handicraft stores in queue order: pending first, then by name. */
export function sortHandicraftStores(stores: HandicraftStore[]): HandicraftStore[] {
  const rank = (store: HandicraftStore): number =>
    store.status === 'pending' ? 0 : store.status === 'approved' ? 1 : 2;
  return [...stores].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

/** A template row is editable only when its text is a non-empty string. */
export function isEditableTemplate(template: NotificationTemplate): boolean {
  return typeof template.text === 'string' && template.text.trim().length > 0;
}

/** Every "YYYY-MM-DD" date from `from` to `to` inclusive (max 366 — the
 * caller caps the range; an invalid or reversed range yields []). */
export function datesInRange(from: string, to: string): string[] {
  const days = daysInRange(from, to);
  if (days === null || days > 366) return [];
  const dates: string[] = [];
  let current = from;
  for (let i = 0; i < days; i++) {
    dates.push(current);
    current = addDaysIso(current, 1);
  }
  return dates;
}

/**
 * Remittances embedded on commissions (the Phase 2 contract — GET
 * /commissions embeds each commission's remittance; there is no
 * separate remittances list endpoint there). The fallback source for
 * listRemittances when Lane 1's dedicated endpoint is not live yet.
 * Each row keeps its commission so the approve call can use the
 * verified POST /commissions/:id/approve endpoint.
 */
export interface RemittanceRow {
  remittance: Remittance;
  commission: Commission;
}

export function remittancesFromCommissions(commissions: Commission[]): RemittanceRow[] {
  return commissions
    .filter((c) => c.remittance !== null && c.remittance !== undefined)
    .map((commission) => ({ remittance: commission.remittance as Remittance, commission }));
}

/**
 * Room-nights of one hotel stay overlapping a "YYYY-MM-DD" range
 * [from, to] (check-out day is not a stayed night — a stay ending on
 * `from` contributes 0). Multiplied by the rooms booked.
 */
export function overlappingNights(
  checkIn: string,
  checkOut: string,
  from: string,
  to: string,
  rooms: number,
): number {
  const stayStart = checkIn > from ? checkIn : from;
  const stayEnd = checkOut < addDaysIso(to, 1) ? checkOut : addDaysIso(to, 1);
  if (stayEnd <= stayStart) return 0;
  const nights = nightsBetween(stayStart, stayEnd);
  if (nights === null) return 0;
  return nights * Math.max(0, rooms);
}
