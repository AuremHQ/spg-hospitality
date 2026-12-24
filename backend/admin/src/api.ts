/**
 * Admin API client — the only place that talks to the backend.
 *
 * Endpoints are exactly the Phase 1 contract in `../../schema-mapping.md`:
 *   POST /api/v1/auth/admin/login { email, password, totpCode }
 *   GET  /api/v1/admin/restaurants?status=pending|approved|rejected
 *   POST /api/v1/admin/restaurants/:id/approve
 *   POST /api/v1/admin/restaurants/:id/reject { reason }
 *   GET  /api/v1/admin/menus?status=pending
 *   POST /api/v1/admin/menus/:id/approve
 *   POST /api/v1/admin/menus/:id/reject { reason }
 *
 * The JWT from login is kept in sessionStorage (admin console only) and
 * sent as `Authorization: Bearer <token>` on every admin call.
 */

import {
  addDaysIso,
  licenceExpiries,
  parsePaginated,
} from './format';
import type {
  AdminLoginData,
  ApiEnvelope,
  AssignPooledNumbersInput,
  Booking,
  BookingPayments,
  CallLog,
  Commission,
  CommissionSettings,
  CreateBookingInput,
  CreateRoomInput,
  DataHealth,
  Hotel,
  HotelBooking,
  HotelStatus,
  LicenceExpiry,
  Menu,
  MenuStatus,
  PaginatedList,
  Payment,
  PooledNumberAssignment,
  Restaurant,
  RestaurantStatus,
  Review,
  Room,
  RoomAvailability,
  SecurityAudit,
  SetAvailabilityInput,
  SetAvailabilityRangeInput,
  UpdateRoomInput,
  Walkin,
  WorkerJobLog,
} from './types';

const TOKEN_KEY = 'spg-admin-token';
const ROLE_KEY = 'spg-admin-role';

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

function getStoredToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function getStoredRole(): string | null {
  try {
    return sessionStorage.getItem(ROLE_KEY);
  } catch {
    return null;
  }
}

export function isSignedIn(): boolean {
  return getStoredToken() !== null;
}

export function signOut(): void {
  try {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(ROLE_KEY);
  } catch {
    // Storage unavailable — the in-memory token is already gone with the page.
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (init?.headers) {
    for (const [key, value] of Object.entries(init.headers as Record<string, string>)) {
      headers[key] = value;
    }
  }

  let res: Response;
  try {
    res = await fetch(`/api/v1${path}`, { ...init, headers });
  } catch (error) {
    throw new ApiError(
      error instanceof Error ? `Network error: ${error.message}` : 'Network error',
      0,
    );
  }

  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }

  if (!res.ok || !isSuccessEnvelope<T>(body)) {
    const message = failureMessage(body) ?? `Request failed (${res.status})`;
    throw new ApiError(message, res.status);
  }
  return body.data;
}

function isSuccessEnvelope<T>(body: unknown): body is ApiEnvelope<T> & { success: true } {
  return (
    typeof body === 'object' &&
    body !== null &&
    (body as { success?: unknown }).success === true &&
    'data' in body
  );
}

function failureMessage(body: unknown): string | null {
  if (typeof body !== 'object' || body === null) return null;
  const error = (body as { error?: unknown }).error;
  if (typeof error === 'object' && error !== null && typeof (error as { message?: unknown }).message === 'string') {
    return (error as { message: string }).message;
  }
  if (typeof (body as { message?: unknown }).message === 'string') {
    return (body as { message: string }).message;
  }
  return null;
}

/** Admin login. Stores the JWT + role in sessionStorage on success. */
export async function login(
  email: string,
  password: string,
  totpCode: string,
): Promise<{ userId: string; role: string }> {
  const data = await request<AdminLoginData>('/auth/admin/login', {
    method: 'POST',
    body: JSON.stringify({ email, password, totpCode }),
  });
  try {
    sessionStorage.setItem(TOKEN_KEY, data.accessToken);
    sessionStorage.setItem(ROLE_KEY, data.role);
  } catch {
    // Storage unavailable — the token still works for this page session
    // only if the caller keeps it; the app re-asks for login on reload.
  }
  return { userId: data.userId, role: data.role };
}

export async function listRestaurants(status: RestaurantStatus): Promise<Restaurant[]> {
  return request<Restaurant[]>(`/admin/restaurants?status=${status}`);
}

export async function approveRestaurant(id: string): Promise<unknown> {
  return request(`/admin/restaurants/${encodeURIComponent(id)}/approve`, { method: 'POST' });
}

export async function rejectRestaurant(id: string, reason: string): Promise<unknown> {
  return request(`/admin/restaurants/${encodeURIComponent(id)}/reject`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

export async function listMenus(status: MenuStatus): Promise<Menu[]> {
  return request<Menu[]>(`/admin/menus?status=${status}`);
}

export async function approveMenu(id: string): Promise<unknown> {
  return request(`/admin/menus/${encodeURIComponent(id)}/approve`, { method: 'POST' });
}

export async function rejectMenu(id: string, reason: string): Promise<unknown> {
  return request(`/admin/menus/${encodeURIComponent(id)}/reject`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

/**
 * Bookings + commissions (Phase 2, blueprint §4, §7, §10, §11, §19).
 *
 * Endpoints (Phase 2 backend contract):
 *   GET  /bookings/restaurant/:id[?date=YYYY-MM-DD | ?from=..&to=..]
 *   POST /bookings/:id/confirm | /cancel { reason } | /no-show | /complete
 *   POST /bookings { …, source: 'call', callId? } — "New booking (by phone)"
 *   GET  /commissions
 *   POST /commissions/:id/approve
 *   GET  /commissions/settings
 *
 * Date query params are a narrowing hint: the UI also filters client-side
 * by date, so a server that ignores the params still shows the right tab.
 *
 * Restaurant scoping: super admin passes a real restaurant id (or uses
 * listAllBookings below); a restaurant admin passes the literal id "me"
 * and the backend resolves it from the JWT to that admin's own restaurant
 * — a restaurant admin never sees another restaurant's bookings.
 */
export async function listBookings(
  restaurantId: string,
  range?: { date?: string; from?: string; to?: string },
): Promise<Booking[]> {
  const query = new URLSearchParams();
  if (range?.date) query.set('date', range.date);
  if (range?.from) query.set('from', range.from);
  if (range?.to) query.set('to', range.to);
  const suffix = query.toString() ? `?${query.toString()}` : '';
  return request<Booking[]>(`/bookings/restaurant/${encodeURIComponent(restaurantId)}${suffix}`);
}

/** Super admin: bookings across every approved restaurant, merged. */
export async function listAllBookings(range?: { date?: string; from?: string; to?: string }): Promise<Booking[]> {
  const restaurants = await listRestaurants('approved');
  const perRestaurant = await Promise.all(
    restaurants.map((restaurant) =>
      listBookings(restaurant.id, range).catch(() => [] as Booking[]),
    ),
  );
  const merged = perRestaurant.flat();
  merged.sort((a, b) => `${a.date} ${a.timeSlot}`.localeCompare(`${b.date} ${b.timeSlot}`));
  return merged;
}

export async function createBooking(input: CreateBookingInput): Promise<Booking> {
  return request<Booking>('/bookings', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function confirmBooking(id: string): Promise<unknown> {
  return request(`/bookings/${encodeURIComponent(id)}/confirm`, { method: 'POST' });
}

export async function cancelBooking(id: string, reason: string): Promise<unknown> {
  return request(`/bookings/${encodeURIComponent(id)}/cancel`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

export async function markBookingNoShow(id: string): Promise<unknown> {
  return request(`/bookings/${encodeURIComponent(id)}/no-show`, { method: 'POST' });
}

export async function completeBooking(id: string): Promise<unknown> {
  return request(`/bookings/${encodeURIComponent(id)}/complete`, { method: 'POST' });
}

/** Super admin only: all commissions due (Model A, §7). Each commission
 * carries its remittance (if the driver/guide has remitted) — there is no
 * separate GET /remittances endpoint in the Phase 2 contract. */
export async function listCommissions(): Promise<Commission[]> {
  return request<Commission[]>('/commissions');
}

/**
 * Super admin only: approve a remittance (checks the bank reference
 * against SPG's bank account, §7/§19). The Phase 2 contract has one
 * approve endpoint — POST /commissions/:id/approve — called with the
 * COMMISSION id; the backend marks the linked remittance approved.
 */
export async function approveCommission(id: string): Promise<unknown> {
  return request(`/commissions/${encodeURIComponent(id)}/approve`, { method: 'POST' });
}

/** Super admin only: the configured commission rate — display only. */
export async function getCommissionSettings(): Promise<
  CommissionSettingsLive & CommissionSettings
> {
  const data = await request<CommissionSettingsLive>('/commissions/settings');
  return { ...data, commissionRate: data.rate ?? null };
}

/**
 * Payments (Phase 3, blueprint §6, §10, §19).
 *
 * Endpoints (Phase 3 backend contract — Lane 1 builds these in parallel;
 * the shapes below are the blueprint contract, see types.ts):
 *   GET  /bookings/:id/payments — payments for one booking + summary
 *   POST /payments/:id/confirm
 *   POST /payments/:id/dispute { reason }
 *   GET  /payments/:id — one payment, the receipt view
 *
 * There is NO per-restaurant payments list endpoint in the contract, so
 * the queue follows the same merge pattern as listAllBookings: list the
 * restaurant's bookings, then GET /bookings/:id/payments for each and
 * merge. A per-booking fetch that fails is skipped ([]) so one bad
 * booking never empties the whole queue. If Lane 1 adds a
 * GET /admin/payments?restaurant=… endpoint, swap listRestaurantPayments
 * to it with no UI change.
 *
 * Role scoping: a restaurant admin passes the literal id "me" and the
 * backend resolves it from the JWT to that admin's own restaurant — a
 * restaurant admin never sees another restaurant's payments. The queue
 * fetches bookings for the picked date plus the 2 days before it, then
 * keeps only payments recorded ON the picked date: a payment is normally
 * recorded the same day as the meal, but a payment recorded today for
 * yesterday's booking must still show in today's totals.
 */
export async function listBookingPayments(bookingId: string): Promise<BookingPayments> {
  return request<BookingPayments>(`/bookings/${encodeURIComponent(bookingId)}/payments`);
}

/** Payments recorded on one date for one restaurant ('me' = own restaurant). */
export async function listRestaurantPayments(restaurantId: string, date: string): Promise<Payment[]> {
  const bookings = await listBookings(restaurantId, {
    from: addDaysIso(date, -2),
    to: date,
  }).catch(() => [] as Booking[]);
  const perBooking = await Promise.all(
    bookings.map((booking) => listBookingPayments(booking.id).catch(() => null)),
  );
  const merged: Payment[] = [];
  for (const result of perBooking) {
    if (result) merged.push(...result.payments);
  }
  const seen = new Set<string>();
  const deduped = merged.filter((payment) => {
    if (seen.has(payment.id)) return false;
    seen.add(payment.id);
    return true;
  });
  deduped.sort((a, b) => (b.recordedAt ?? '').localeCompare(a.recordedAt ?? ''));
  return deduped.filter((payment) => (payment.recordedAt ?? '').startsWith(date));
}

/** Super admin: payments recorded on one date across every approved restaurant. */
export async function listAllPayments(date: string): Promise<Payment[]> {
  const restaurants = await listRestaurants('approved');
  const perRestaurant = await Promise.all(
    restaurants.map((restaurant) => listRestaurantPayments(restaurant.id, date).catch(() => [] as Payment[])),
  );
  const merged = perRestaurant.flat();
  merged.sort((a, b) => (b.recordedAt ?? '').localeCompare(a.recordedAt ?? ''));
  return merged;
}

/** Restaurant confirms receipt of a payment (blueprint §6 step 5). */
export async function confirmPayment(id: string): Promise<unknown> {
  return request(`/payments/${encodeURIComponent(id)}/confirm`, { method: 'POST' });
}

/** Restaurant flags a payment as disputed — the super admin sees the UTR
 * and screenshot and helps resolve it; the app never decides who is right. */
export async function disputePayment(id: string, reason: string): Promise<unknown> {
  return request(`/payments/${encodeURIComponent(id)}/dispute`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

/** One payment — the receipt view (blueprint §4: "the app generates a
 * receipt from the recorded payment"). */
export async function getPaymentReceipt(id: string): Promise<Payment> {
  return request<Payment>(`/payments/${encodeURIComponent(id)}`);
}

/**
 * Calls (Phase 3, blueprint §5, §10, §19).
 *
 * Endpoints (Phase 3 backend contract):
 *   GET /restaurants/:id/calls — call log for one restaurant
 *   GET /calls/:id — one call (detail + recording link)
 *
 * Role scoping: same "me" convention as bookings/payments — a restaurant
 * admin passes "me" and the backend resolves it from the JWT, so a
 * restaurant admin only ever sees their own restaurant's calls. Super
 * admin lists every approved restaurant's log and merges (same pattern
 * as listAllBookings / listAllPayments).
 */
export async function listRestaurantCalls(restaurantId: string): Promise<CallLog[]> {
  return request<CallLog[]>(`/restaurants/${encodeURIComponent(restaurantId)}/calls`);
}

/** Super admin: the call log across every approved restaurant, newest first. */
export async function listAllCalls(): Promise<CallLog[]> {
  const restaurants = await listRestaurants('approved');
  const perRestaurant = await Promise.all(
    restaurants.map((restaurant) => listRestaurantCalls(restaurant.id).catch(() => [] as CallLog[])),
  );
  const merged = perRestaurant.flat();
  merged.sort((a, b) => (b.startTime ?? b.createdAt ?? '').localeCompare(a.startTime ?? a.createdAt ?? ''));
  return merged;
}

/** One call — detail view with the recording link. */
export async function getCall(id: string): Promise<CallLog> {
  return request<CallLog>(`/calls/${encodeURIComponent(id)}`);
}

/**
 * Pooled-number assignment (Phase 3, blueprint §5 — super admin only).
 *
 * Endpoint (Phase 3 backend contract, Lane 1):
 *   POST /admin/restaurants/:id/pooled-numbers { bookingNumber, supportNumber }
 *
 * Booking calls and support calls use SEPARATE numbers — they never mix.
 * Assumption (flagged in the Lane 3 report): the Phase 2 restaurant
 * entity has only one `pooled_number` column, so Lane 1 decides where the
 * support number lives; the UI sends both numbers in one call and reads
 * the current booking number back from the restaurant record.
 */
export async function assignPooledNumbers(
  restaurantId: string,
  input: AssignPooledNumbersInput,
): Promise<PooledNumberAssignment> {
  return request<PooledNumberAssignment>(
    `/admin/restaurants/${encodeURIComponent(restaurantId)}/pooled-numbers`,
    { method: 'POST', body: JSON.stringify(input) },
  );
}

/**
 * Reviews (Phase 4, blueprint §4, §10, §11, §19).
 *
 * Endpoints (Phase 4 backend contract — Lane 1 builds these in
 * parallel; the shapes below are the blueprint contract, see
 * types.ts; NO review endpoint exists in the Phase 3 base yet):
 *   GET  /restaurants/:id/reviews?page=&limit= — paginated
 *        { items, meta } inside data (§20: pagination everywhere);
 *        a bare array is accepted too (see parsePaginated).
 *   POST /restaurants/:id/reviews/:reviewId/reply { reply } —
 *        restaurant reply (§11 reviews.reply; §10 "reply to
 *        reviews") — verified against Lane 1's controller (merge
 *        fix, Phase 4: the reply lives under the restaurant path,
 *        not /reviews/:id/reply).
 *
 * There is NO flag/hide endpoint in the contract, so the panel does
 * NOT invent one: flagging/hiding a review is a local admin-only
 * marked state in ReviewsModeration (never sent to the backend).
 * If Lane 1 adds POST /reviews/:id/flag, wire it here with no UI
 * change beyond dropping the local-only note.
 *
 * Role scoping: same "me" convention as bookings/payments/calls — a
 * restaurant admin passes "me" and the backend resolves it from the
 * JWT, so a restaurant admin only ever sees their own restaurant's
 * reviews. Super admin merges across approved restaurants (same
 * pattern as listAllBookings / listAllPayments / listAllCalls).
 */
export async function listReviews(
  restaurantId: string,
  page = 1,
  limit = 20,
): Promise<PaginatedList<Review>> {
  const data = await request<PaginatedList<Review> | Review[]>(
    `/restaurants/${encodeURIComponent(restaurantId)}/reviews?page=${page}&limit=${limit}`,
  );
  return parsePaginated<Review>(data);
}

/** Super admin: reviews across every approved restaurant, newest first. */
export async function listAllReviews(page = 1, limit = 20): Promise<PaginatedList<Review>> {
  const restaurants = await listRestaurants('approved');
  const perRestaurant = await Promise.all(
    restaurants.map((restaurant) => listReviews(restaurant.id, 1, 50).catch(() => null)),
  );
  const merged: Review[] = [];
  for (const result of perRestaurant) {
    if (result) merged.push(...result.items);
  }
  merged.sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
  const total = merged.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const start = (page - 1) * limit;
  return {
    items: merged.slice(start, start + limit),
    meta: { page, limit, total, totalPages },
  };
}

/** Restaurant reply to a review (blueprint §10: "reply to reviews"). */
export async function replyToReview(
  restaurantId: string,
  id: string,
  reply: string,
): Promise<Review> {
  return request<Review>(
    `/restaurants/${encodeURIComponent(restaurantId)}/reviews/${encodeURIComponent(id)}/reply`,
    {
      method: 'POST',
      body: JSON.stringify({ reply }),
    },
  );
}

/**
 * Walk-ins (Phase 4, blueprint §4, §10, §11, §19).
 *
 * Endpoints (verified against Lane 1's controller, merge fix
 * Phase 4 — the waitlist lives under /waitlist, not /walkins, and
 * there is no call-next endpoint: the panel picks the lowest
 * waiting number and calls that entry):
 *   GET  /restaurants/:id/waitlist — live queue for one restaurant
 *        (bare array or { items, meta } — both accepted).
 *   POST /restaurants/:id/waitlist/:walkinId/call — call one party.
 *   POST /restaurants/:id/waitlist/:walkinId/seated — mark seated.
 *   POST /restaurants/:id/waitlist/:walkinId/left — mark left.
 *
 * Role scoping: a restaurant admin passes "me" and the backend
 * resolves it to their own restaurant (merge fix, Phase 4).
 */
export async function listWalkins(restaurantId: string): Promise<Walkin[]> {
  const data = await request<PaginatedList<Walkin> | Walkin[]>(
    `/restaurants/${encodeURIComponent(restaurantId)}/waitlist`,
  );
  return parsePaginated<Walkin>(data).items;
}

/** Super admin: the live queue across every approved restaurant. */
export async function listAllWalkins(): Promise<Walkin[]> {
  const restaurants = await listRestaurants('approved');
  const perRestaurant = await Promise.all(
    restaurants.map((restaurant) => listWalkins(restaurant.id).catch(() => [] as Walkin[])),
  );
  const merged = perRestaurant.flat();
  merged.sort((a, b) => a.waitlistNumber - b.waitlistNumber);
  return merged;
}

/** Call one waiting party (the panel picks the lowest waiting number). */
export async function callNextWalkin(restaurantId: string, id: string): Promise<Walkin> {
  return request<Walkin>(
    `/restaurants/${encodeURIComponent(restaurantId)}/waitlist/${encodeURIComponent(id)}/call`,
    { method: 'POST' },
  );
}

/** Mark a walk-in party seated (blueprint §4: restaurant marks them seated). */
export async function markWalkinSeated(restaurantId: string, id: string): Promise<Walkin> {
  return request<Walkin>(
    `/restaurants/${encodeURIComponent(restaurantId)}/waitlist/${encodeURIComponent(id)}/seated`,
    { method: 'POST' },
  );
}

/** Mark a walk-in party left (blueprint §10: "mark seated or left"). */
export async function markWalkinLeft(restaurantId: string, id: string): Promise<Walkin> {
  return request<Walkin>(
    `/restaurants/${encodeURIComponent(restaurantId)}/waitlist/${encodeURIComponent(id)}/left`,
    { method: 'POST' },
  );
}

/**
 * Audit + launch readiness (Phase 4, blueprint §14, §20, §20.1).
 *
 * Endpoints (Phase 4 backend contract — Lane 2 builds these in
 * parallel; the shapes below are the contract this panel assumes;
 * NO audit endpoint exists in the Phase 3 base yet):
 *   GET /admin/audit/data-health — orphan checks { checks: { name:
 *       { count, sampleIds } }, checkedAt } (verified against Lane
 *       2's audit service, merge fix Phase 4 — no issues list, no
 *       retention days reported).
 *   GET /admin/audit/security — route/guard inventory (see
 *       SecurityAudit in types.ts; the panel derives display checks
 *       via securityCheckItems in format.ts).
 *   GET /admin/audit/worker-logs?limit= — recent worker runs, bare
 *       array, newest first (§20.1: every job writes a log row —
 *       job, trigger, action, outcome). A 404 here means Lane 2 has
 *       not exposed the log yet: the dashboard shows "worker log API
 *       not available yet" instead of faking data.
 * Super admin only — all three reject other roles server-side.
 */
export async function getDataHealth(): Promise<DataHealth> {
  return request<DataHealth>('/admin/audit/data-health');
}

export async function getSecurityAudit(): Promise<SecurityAudit> {
  return request<SecurityAudit>('/admin/audit/security');
}

export async function listWorkerLogs(limit = 20): Promise<PaginatedList<WorkerJobLog>> {
  const data = await request<PaginatedList<WorkerJobLog> | WorkerJobLog[]>(
    `/admin/audit/worker-logs?limit=${limit}`,
  );
  return parsePaginated<WorkerJobLog>(data);
}

/**
 * Licence expiries (blueprint §11, §20.1 licence_expiry job): there
 * is no dedicated admin endpoint, so the list is derived client-side
 * from the approved restaurants' recorded FSSAI / liquor expiries.
 * A restaurant whose expiry was never recorded simply has no row —
 * the dashboard says "expiry not recorded", never invents a date.
 */
export async function listLicenceExpiries(withinDays?: number): Promise<LicenceExpiry[]> {
  const restaurants = await listRestaurants('approved');
  return licenceExpiries(restaurants, withinDays);
}

/**
 * Hotels (Phase 5, blueprint §8, §10, §11, §19).
 *
 * Endpoints (VERIFIED against the real backend, merge fix Phase 5 —
 * the backend exposes the admin list + approve/reject on the hotels
 * resource itself, NOT under /admin/hotels as first assumed):
 *   GET  /hotels/admin?status=pending|approved|rejected — bare array
 *        in data (the Phase 1 lesson: admin lists return a bare array,
 *        NOT {items, meta}).
 *   POST /hotels/:id/approve
 *   POST /hotels/:id/reject { reason }
 *
 * Super admin only — the approval queue rejects other roles
 * server-side (blueprint §10: super admin approves new listings).
 */
export async function listHotels(status: HotelStatus): Promise<Hotel[]> {
  return request<Hotel[]>(`/hotels/admin?status=${status}`);
}

export async function approveHotel(id: string): Promise<unknown> {
  return request(`/hotels/${encodeURIComponent(id)}/approve`, { method: 'POST' });
}

export async function rejectHotel(id: string, reason: string): Promise<unknown> {
  return request(`/hotels/${encodeURIComponent(id)}/reject`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

/**
 * Hotel bookings (Phase 5, blueprint §8, §11, §19 — hotel admin
 * screen 4).
 *
 * Endpoints (Phase 5 backend contract — Lane 1 builds these in
 * parallel; the shapes below mirror the table-booking contract in
 * api.ts exactly, with hotel in place of restaurant):
 *   GET  /hotel-bookings/hotel/:id[?from=..&to=..] — bare array in
 *        data. The date params are a narrowing hint: the UI also
 *        filters client-side by check-in, so a server that ignores
 *        the params still shows the right tab.
 *   POST /hotel-bookings/:id/confirm | /cancel { reason } |
 *        /no-show | /complete
 *
 * Role scoping: same "me" convention as table bookings — a hotel
 * admin passes the literal id "me" and the backend resolves it from
 * the JWT to that admin's own hotel (hotels.admin_user_id, §11), so
 * a hotel admin never sees another hotel's bookings. A super admin
 * passes a real hotel id (or uses listAllHotelBookings below).
 * There is NO "new booking (by phone)" for hotels — the blueprint
 * §19 hotel screens list confirm/cancel/no-show/complete only, so
 * the panel does not invent a phone-booking form for hotels.
 */
export async function listHotelBookings(
  hotelId: string,
  range?: { from?: string; to?: string },
): Promise<HotelBooking[]> {
  const query = new URLSearchParams();
  if (range?.from) query.set('from', range.from);
  if (range?.to) query.set('to', range.to);
  const suffix = query.toString() ? `?${query.toString()}` : '';
  return request<HotelBooking[]>(`/hotel-bookings/hotel/${encodeURIComponent(hotelId)}${suffix}`);
}

/** Super admin: hotel bookings across every approved hotel, merged. */
export async function listAllHotelBookings(range?: { from?: string; to?: string }): Promise<HotelBooking[]> {
  const hotels = await listHotels('approved');
  const perHotel = await Promise.all(
    hotels.map((hotel) => listHotelBookings(hotel.id, range).catch(() => [] as HotelBooking[])),
  );
  const merged = perHotel.flat();
  merged.sort((a, b) => `${a.checkIn} ${a.checkOut}`.localeCompare(`${b.checkIn} ${b.checkOut}`));
  return merged;
}

export async function confirmHotelBooking(id: string): Promise<unknown> {
  return request(`/hotel-bookings/${encodeURIComponent(id)}/confirm`, { method: 'POST' });
}

export async function cancelHotelBooking(id: string, reason: string): Promise<unknown> {
  return request(`/hotel-bookings/${encodeURIComponent(id)}/cancel`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

export async function markHotelBookingNoShow(id: string): Promise<unknown> {
  return request(`/hotel-bookings/${encodeURIComponent(id)}/no-show`, { method: 'POST' });
}

export async function completeHotelBooking(id: string): Promise<unknown> {
  return request(`/hotel-bookings/${encodeURIComponent(id)}/complete`, { method: 'POST' });
}

/**
 * Rooms + availability (Phase 5, blueprint §8, §11, §19 — hotel
 * admin screens 2 and 3).
 *
 * Endpoints (Phase 5 backend contract — Lane 1 builds these in
 * parallel; the shapes below are the blueprint contract, see
 * types.ts; NO room endpoint exists in the Phase 4 base yet):
 *   GET    /hotels/:id/rooms — bare array in data (same as the
 *          other admin lists).
 *   POST   /hotels/:id/rooms { roomType, sizeSqft?, bedType?,
 *          maxGuests, pricePerNight, photos? } — add a room type.
 *   PATCH  /hotels/:id/rooms/:roomId { …same fields, all optional }
 *          — edit a room type (price change included, §19 screen 2).
 *   DELETE /hotels/:id/rooms/:roomId — remove a room type.
 *   GET    /hotels/:id/rooms/:roomId/availability?from=..&to=.. —
 *          bare array of { date, roomsFree, priceForDate } in data.
 *   POST   /hotels/:id/rooms/:roomId/availability
 *          { date, roomsFree, priceForDate? } — set one date.
 *   POST   /hotels/:id/rooms/:roomId/availability/range
 *          { from, to, roomsFree, priceForDate? } — set a date range
 *          (inclusive). roomsFree 0 blocks the date(s) (§19 screen 3).
 *          Merge fix (Phase 5): the field is `priceForDate`, not
 *          `price` — the old name 400s under forbidNonWhitelisted.
 *
 * Role scoping: same "me" convention — a hotel admin passes the
 * literal id "me" and the backend resolves it to their own hotel;
 * a super admin passes a real hotel id. The rooms screen is the
 * hotel admin's own hotel only (§19); the super admin picks a hotel
 * from the approved list, exactly like the bookings queue's
 * restaurant picker.
 */
export async function listRooms(hotelId: string): Promise<Room[]> {
  return request<Room[]>(`/hotels/${encodeURIComponent(hotelId)}/rooms`);
}

export async function createRoom(hotelId: string, input: CreateRoomInput): Promise<Room> {
  return request<Room>(`/hotels/${encodeURIComponent(hotelId)}/rooms`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function updateRoom(
  hotelId: string,
  roomId: string,
  input: UpdateRoomInput,
): Promise<Room> {
  return request<Room>(
    `/hotels/${encodeURIComponent(hotelId)}/rooms/${encodeURIComponent(roomId)}`,
    { method: 'PATCH', body: JSON.stringify(input) },
  );
}

export async function deleteRoom(hotelId: string, roomId: string): Promise<unknown> {
  return request(
    `/hotels/${encodeURIComponent(hotelId)}/rooms/${encodeURIComponent(roomId)}`,
    { method: 'DELETE' },
  );
}

export async function listRoomAvailability(
  hotelId: string,
  roomId: string,
  range?: { from?: string; to?: string },
): Promise<RoomAvailability[]> {
  const query = new URLSearchParams();
  if (range?.from) query.set('from', range.from);
  if (range?.to) query.set('to', range.to);
  const suffix = query.toString() ? `?${query.toString()}` : '';
  return request<RoomAvailability[]>(
    `/hotels/${encodeURIComponent(hotelId)}/rooms/${encodeURIComponent(roomId)}/availability${suffix}`,
  );
}

export async function setRoomAvailability(
  hotelId: string,
  roomId: string,
  input: SetAvailabilityInput,
): Promise<RoomAvailability> {
  return request<RoomAvailability>(
    `/hotels/${encodeURIComponent(hotelId)}/rooms/${encodeURIComponent(roomId)}/availability`,
    { method: 'POST', body: JSON.stringify(input) },
  );
}

export async function setRoomAvailabilityRange(
  hotelId: string,
  roomId: string,
  input: SetAvailabilityRangeInput,
): Promise<RoomAvailability[]> {
  return request<RoomAvailability[]>(
    `/hotels/${encodeURIComponent(hotelId)}/rooms/${encodeURIComponent(roomId)}/availability/range`,
    { method: 'POST', body: JSON.stringify(input) },
  );
}

// ---------------------------------------------------------------------------
// Phase 6 — advanced admin (blueprint §4, §7, §9, §10, §14 items 11–13).
//
// CONTRACT STATUS (read before trusting any call below): NONE of the
// Lane 1 / Lane 2 backend endpoints in this section exist in the
// Phase 5 base, and both backend lanes are building in parallel, so
// every path here is an ASSUMED contract following the existing admin
// conventions (bare arrays for admin lists, 'me' resolution for
// restaurant scoping, /admin/<resource>/:id/approve + /reject for
// approval queues — the restaurant-queue pattern from Phase 1).
// The coordinator verifies each path against the backend lanes at
// merge. Where a VERIFIED data path already exists (payments,
// bookings, calls, commissions), the function below uses it as the
// primary or the fallback and says so — the UI never fakes data
// when an assumed endpoint 404s; it shows "not available yet".
// ---------------------------------------------------------------------------

import {
  aggregatePaymentsReport,
  analyticsFromLists,
  analyticsOverviewToSummary,
  datesInRange,
  disputeViewsInRange,
  overlappingNights,
  profileRowToVerifiedPerson,
  verificationStatusOf,
} from './format';
import type {
  AnalyticsOverview,
  AnalyticsSummary,
  CreateOfferInput,
  DisputeView,
  DriverGuideRow,
  HandicraftItem,
  HandicraftStore,
  HandicraftStoreStatus,
  NotificationBudgets,
  NotificationTemplate,
  Offer,
  PartnerDiscount,
  RejectVerificationInput,
  Remittance,
  RemittanceStatus,
  ReportRow,
  UpdateBudgetsInput,
  UpdateOfferInput,
  UpdateTemplateInput,
  VerifiedPerson,
  VerificationStatus,
} from './types';

/**
 * Driver/guide verification (Lane 1, blueprint §7, §10, §11).
 *
 * VERIFIED endpoints (merge check Dec 4 2026):
 *   GET  /drivers?scope=all — bare array, super admin only (raw rows,
 *        phone UNMASKED — masked client-side before display)
 *   GET  /guides?scope=all — same
 *   POST /drivers/:id/verify — marks the ID verified
 *   POST /drivers/:id/reject { reason } — suspends + stores the reason
 *   (same four under /guides)
 *
 * There is NO status filter on the server: the panel derives the
 * verification status client-side (suspended = rejected, idVerified =
 * verified, else pending) and filters by the requested tab.
 * Insurance-expiry blocking is computed client-side (see
 * insuranceState / isBlockedFromTrips in format.ts) — the backend
 * also blocks bookings on lapsed insurance (§7 expiry cron), the panel
 * only DISPLAYS the block state, it never enforces it.
 */
export async function listDrivers(status: VerificationStatus): Promise<VerifiedPerson[]> {
  const data = await request<DriverGuideRow[] | PaginatedList<DriverGuideRow>>(
    '/drivers?scope=all',
  );
  const rows = parsePaginated<DriverGuideRow>(data).items;
  return rows
    .map((row) => profileRowToVerifiedPerson(row, 'driver'))
    .filter((person) => verificationStatusOf(person) === status);
}

export async function listGuides(status: VerificationStatus): Promise<VerifiedPerson[]> {
  const data = await request<DriverGuideRow[] | PaginatedList<DriverGuideRow>>(
    '/guides?scope=all',
  );
  const rows = parsePaginated<DriverGuideRow>(data).items;
  return rows
    .map((row) => profileRowToVerifiedPerson(row, 'guide'))
    .filter((person) => verificationStatusOf(person) === status);
}

export async function approveDriver(id: string): Promise<unknown> {
  return request(`/drivers/${encodeURIComponent(id)}/verify`, { method: 'POST' });
}

export async function rejectDriver(id: string, input: RejectVerificationInput): Promise<unknown> {
  return request(`/drivers/${encodeURIComponent(id)}/reject`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function approveGuide(id: string): Promise<unknown> {
  return request(`/guides/${encodeURIComponent(id)}/verify`, { method: 'POST' });
}

export async function rejectGuide(id: string, input: RejectVerificationInput): Promise<unknown> {
  return request(`/guides/${encodeURIComponent(id)}/reject`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

/**
 * Remittance approvals (Lane 1 extends commissions, blueprint §7,
 * §14 item 11). Super admin only.
 *
 * VERIFIED endpoints (merge check Dec 4 2026):
 *   GET  /commissions/remittances — bare array, no status filter
 *   POST /commissions/remittances/:id/approve — approves by the
 *        REMITTANCE id (not the commission id — POST
 *        /commissions/:id/approve is the commission approve, a
 *        different action). The list is filtered client-side by
 *        status. Rows carry no driver/guide name — the screen shows
 *        'the driver/guide' when it is missing.
 */
export async function listRemittances(status?: RemittanceStatus): Promise<Remittance[]> {
  const data = await request<PaginatedList<Remittance> | Remittance[]>(
    '/commissions/remittances',
  );
  const rows = parsePaginated<Remittance>(data).items;
  return status ? rows.filter((remittance) => remittance.status === status) : rows;
}

/** Approve a remittance by its own id. */
export async function approveRemittance(remittanceId: string): Promise<unknown> {
  return request(`/commissions/remittances/${encodeURIComponent(remittanceId)}/approve`, {
    method: 'POST',
  });
}

/**
 * Reports (§14 item 11): payments per restaurant per day, average
 * bill, method split, disputed payments. Read-only.
 *
 * There is NO server reports endpoint in the Phase 5 base and none
 * is named in schema-mapping.md, so the report is aggregated
 * client-side from the VERIFIED payment endpoints (listAllPayments /
 * listRestaurantPayments, Phase 3) via aggregatePaymentsReport in
 * format.ts. If Lane 2 adds GET /admin/reports/payments, swap this
 * function to it with no UI change. The range is capped at 31 days
 * by the caller — one listAllPayments call per day is already heavy.
 */
export async function getPaymentsReport(
  from: string,
  to: string,
  restaurantId?: string,
): Promise<ReportRow[]> {
  const dates = datesInRange(from, to);
  const perDay = await Promise.all(
    dates.map((date) =>
      restaurantId
        ? listRestaurantPayments(restaurantId, date).catch(() => [] as Payment[])
        : listAllPayments(date).catch(() => [] as Payment[]),
    ),
  );
  return aggregatePaymentsReport(perDay.flat(), from, to);
}

/**
 * Disputes (§14 item 11, §6): disputed payments with their evidence
 * (UTR + screenshot link + payment/booking detail). The app shows the
 * evidence only — it NEVER decides who is right.
 *
 * VERIFIED endpoints (merge check Dec 4 2026):
 *   GET   /admin/disputes?restaurantId=…&resolved=… — bare array of
 *         DisputeView {payment, evidence, booking, bookingKind,
 *         resolution}. The payment row is the RAW entity (no
 *         restaurantName/customerName enrichment), so the screen shows
 *         "not recorded" for those. The server has no date filter —
 *         the panel filters by payment.recordedAt client-side.
 *   PATCH /admin/disputes/:id/resolve { resolutionNote } — records
 *         the note; the payment status stays 'disputed' so the money
 *         trail never changes. The dispute id IS the payment id.
 */
export async function listDisputes(
  from: string,
  to: string,
  restaurantId?: string,
): Promise<DisputeView[]> {
  const query = new URLSearchParams();
  if (restaurantId) query.set('restaurantId', restaurantId);
  const suffix = query.toString();
  const data = await request<PaginatedList<DisputeView> | DisputeView[]>(
    `/admin/disputes${suffix ? `?${suffix}` : ''}`,
  );
  const views = parsePaginated<DisputeView>(data).items;
  return disputeViewsInRange(views, from, to);
}

/** Mark a disputed payment resolved, with the resolution note. */
export async function resolveDispute(paymentId: string, note: string): Promise<unknown> {
  return request(`/admin/disputes/${encodeURIComponent(paymentId)}/resolve`, {
    method: 'PATCH',
    body: JSON.stringify({ resolutionNote: note }),
  });
}

/**
 * Notification templates + budgets (§9, §19).
 *
 * VERIFIED endpoints (merge check Dec 4 2026 — built by the merge
 * fix, no Phase 6 lane owned them):
 *   GET   /admin/notifications/templates — bare array
 *   PATCH /admin/notifications/templates/:key { text }
 *   GET   /admin/notifications/budgets
 *   PATCH /admin/notifications/budgets { whatsappMonthly, smsMonthly,
 *         pushMonthly?, emailMonthly? } — monthly caps in ₹
 *
 * Templates live in code (modules/notifications/templates.ts); an
 * edit stores an override row, and sent messages render through it,
 * so edits take effect at once. WhatsApp templates need Meta
 * approval again after any edit (§9, §19).
 */
export async function listNotificationTemplates(): Promise<NotificationTemplate[]> {
  const data = await request<PaginatedList<NotificationTemplate> | NotificationTemplate[]>(
    '/admin/notifications/templates',
  );
  return parsePaginated<NotificationTemplate>(data).items;
}

export async function updateNotificationTemplate(
  key: string,
  input: UpdateTemplateInput,
): Promise<NotificationTemplate> {
  return request<NotificationTemplate>(`/admin/notifications/templates/${encodeURIComponent(key)}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export async function getNotificationBudgets(): Promise<NotificationBudgets> {
  return request<NotificationBudgets>('/admin/notifications/budgets');
}

export async function updateNotificationBudgets(input: UpdateBudgetsInput): Promise<NotificationBudgets> {
  return request<NotificationBudgets>('/admin/notifications/budgets', {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

/**
 * Analytics dashboard (§14 item 13): bookings, revenue, occupancy,
 * call volumes, notification delivery rates. Super-admin view +
 * restaurant-admin scoped view (the 'me' resolution).
 *
 * VERIFIED endpoint (merge check Dec 4 2026): GET
 * /admin/analytics/overview?from=..&to=..[&restaurantId=..] — nested
 * overview, flattened into AnalyticsSummary via
 * analyticsOverviewToSummary (see format.ts for the honest nulls).
 * On a 404 the dashboard falls back to client-side aggregation from
 * the VERIFIED endpoints (bookings, payments, calls, hotel bookings
 * + rooms for occupancy) via analyticsFromLists — notification
 * delivery rates are then "not reported yet", never invented.
 * Occupancy in the fallback is booked room-nights / available
 * room-nights across the approved hotels in the range.
 */
export async function getAnalytics(
  scope: 'all' | 'me',
  from: string,
  to: string,
): Promise<AnalyticsSummary> {
  const query = new URLSearchParams({ from, to });
  if (scope === 'me') query.set('restaurantId', 'me');
  try {
    const overview = await request<AnalyticsOverview>(`/admin/analytics/overview?${query.toString()}`);
    return analyticsOverviewToSummary(overview, from, to, scope === 'me' ? 'me' : null);
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 404) throw error;
    return getAnalyticsFallback(scope, from, to);
  }
}

async function getAnalyticsFallback(
  scope: 'all' | 'me',
  from: string,
  to: string,
): Promise<AnalyticsSummary> {
  const dates = datesInRange(from, to);
  const [bookings, calls, hotelBookings] = await Promise.all([
    scope === 'me' ? listBookings('me', { from, to }) : listAllBookings({ from, to }),
    scope === 'me' ? listRestaurantCalls('me') : listAllCalls(),
    listAllHotelBookings({ from, to }),
  ]);
  const perDay = await Promise.all(
    dates.map((date) =>
      scope === 'me'
        ? listRestaurantPayments('me', date).catch(() => [] as Payment[])
        : listAllPayments(date).catch(() => [] as Payment[]),
    ),
  );
  const payments = perDay.flat();
  const days = dates.length;
  let roomNightsBooked = 0;
  let roomNightsAvailable = 0;
  if (scope === 'all') {
    const hotels = await listHotels('approved').catch(() => [] as Hotel[]);
    const roomsPerHotel = await Promise.all(
      hotels.map((hotel) => listRooms(hotel.id).catch(() => [] as Room[])),
    );
    roomNightsAvailable = roomsPerHotel.flat().length * days;
    for (const booking of hotelBookings) {
      roomNightsBooked += overlappingNights(booking.checkIn, booking.checkOut, from, to, booking.rooms);
    }
  }
  return analyticsFromLists({
    bookings,
    payments,
    calls,
    roomNightsBooked: scope === 'all' ? roomNightsBooked : null,
    roomNightsAvailable: scope === 'all' ? roomNightsAvailable : null,
    from,
    to,
    restaurantId: scope === 'me' ? 'me' : null,
  });
}

/**
 * Handicrafts approval (Lane 2, §4, §11, §19).
 *
 * VERIFIED endpoints (merge check Dec 4 2026):
 *   GET  /admin/handicrafts/stores — bare array; the server IGNORES
 *        any status query, so the panel filters by status client-side
 *   POST /admin/handicrafts/stores/:id/approve
 *   POST /admin/handicrafts/stores/:id/reject { reason }
 *   GET  /admin/handicrafts/stores/:id/items — bare array
 *   GET  /admin/handicrafts/stores/:id/discounts — bare array
 */
export async function listHandicraftStores(status: HandicraftStoreStatus): Promise<HandicraftStore[]> {
  const data = await request<PaginatedList<HandicraftStore> | HandicraftStore[]>(
    '/admin/handicrafts/stores',
  );
  const stores = parsePaginated<HandicraftStore>(data).items;
  return stores.filter((store) => store.status === status);
}

export async function approveHandicraftStore(id: string): Promise<unknown> {
  return request(`/admin/handicrafts/stores/${encodeURIComponent(id)}/approve`, { method: 'POST' });
}

export async function rejectHandicraftStore(id: string, reason: string): Promise<unknown> {
  return request(`/admin/handicrafts/stores/${encodeURIComponent(id)}/reject`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

export async function listHandicraftItems(storeId: string): Promise<HandicraftItem[]> {
  const data = await request<PaginatedList<HandicraftItem> | HandicraftItem[]>(
    `/admin/handicrafts/stores/${encodeURIComponent(storeId)}/items`,
  );
  return parsePaginated<HandicraftItem>(data).items;
}

export async function listPartnerDiscounts(storeId: string): Promise<PartnerDiscount[]> {
  const data = await request<PaginatedList<PartnerDiscount> | PartnerDiscount[]>(
    `/admin/handicrafts/stores/${encodeURIComponent(storeId)}/discounts`,
  );
  return parsePaginated<PartnerDiscount>(data).items;
}

/**
 * Offers management (Lane 2, §14 item 12, §11 `offers` table).
 *
 * VERIFIED endpoints (merge check Dec 4 2026) — restaurant-scoped,
 * not /admin/offers:
 *   GET   /admin/offers?restaurantId=… — bare array ('me' = own
 *         restaurant for a restaurant admin)
 *   POST  /restaurants/:id/offers { type, value, validFrom, validTo,
 *         terms?, repeatCustomer? }
 *   PATCH /restaurants/:id/offers/:offerId { …same fields, all optional }
 *   POST  /restaurants/:id/offers/:offerId/expire — sets status inactive
 * Update/expire take the restaurant id from the offer row — the
 * server needs it in the path.
 * Offer types: flat_pct / flat_amt / happy_hour / prebook (entity
 * enum). No loyalty-points currency exists — the blueprint does not
 * specify one, so none is invented here.
 */
export async function listOffers(restaurantId: string): Promise<Offer[]> {
  const data = await request<PaginatedList<Offer> | Offer[]>(
    `/admin/offers?restaurantId=${encodeURIComponent(restaurantId)}`,
  );
  return parsePaginated<Offer>(data).items;
}

/** Super admin: offers across every approved restaurant, merged. */
export async function listAllOffers(): Promise<Offer[]> {
  const restaurants = await listRestaurants('approved');
  const perRestaurant = await Promise.all(
    restaurants.map((restaurant) => listOffers(restaurant.id).catch(() => [] as Offer[])),
  );
  return perRestaurant.flat();
}

export async function createOffer(input: CreateOfferInput): Promise<Offer> {
  const { restaurantId, ...body } = input;
  return request<Offer>(`/restaurants/${encodeURIComponent(restaurantId)}/offers`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function updateOffer(
  restaurantId: string,
  id: string,
  input: UpdateOfferInput,
): Promise<Offer> {
  return request<Offer>(
    `/restaurants/${encodeURIComponent(restaurantId)}/offers/${encodeURIComponent(id)}`,
    { method: 'PATCH', body: JSON.stringify(input) },
  );
}

export async function expireOffer(restaurantId: string, id: string): Promise<Offer> {
  return request<Offer>(
    `/restaurants/${encodeURIComponent(restaurantId)}/offers/${encodeURIComponent(id)}/expire`,
    { method: 'POST' },
  );
}

/** Admin manage: add restaurant/menu, all users, settings. */
export interface CreateRestaurantInput {
  name: string;
  address: string;
  cuisine?: string;
  priceForTwo?: number;
  phone?: string;
  qrImageUrl?: string;
}

export async function createRestaurant(
  input: CreateRestaurantInput,
): Promise<Restaurant> {
  return request<Restaurant>('/admin/restaurants', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export interface CreateMenuItemInput {
  name: string;
  price: number;
  description?: string;
  veg?: boolean;
}

export async function createMenuItem(
  restaurantId: string,
  input: CreateMenuItemInput,
): Promise<Menu> {
  return request<Menu>(
    `/admin/restaurants/${encodeURIComponent(restaurantId)}/menus`,
    { method: 'POST', body: JSON.stringify(input) },
  );
}

export interface AdminUser {
  id: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  role: string;
  status: string;
  companyName: string | null;
  vehicleReg: string | null;
  createdAt: string;
}

export async function listAllUsers(role?: string): Promise<AdminUser[]> {
  const suffix = role ? `?role=${encodeURIComponent(role)}` : '';
  return request<AdminUser[]>(`/admin/users${suffix}`);
}

export interface CommissionSettingsLive {
  rate: number;
  note?: string;
  remittancePeriod?: string;
}

export async function updateCommissionSettings(input: {
  rate?: number;
  remittancePeriod?: string;
}): Promise<CommissionSettingsLive> {
  return request<CommissionSettingsLive>('/commissions/settings', {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}
