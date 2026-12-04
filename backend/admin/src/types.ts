/**
 * Shared types for the SPG super-admin panel.
 *
 * Shapes follow the Phase 1 API contract in
 * `../../schema-mapping.md` (admin endpoints) and the Phase 0 entities.
 * Fields the contract does not guarantee are optional, so the UI renders
 * a neutral "not provided" note instead of crashing when the server
 * omits them.
 */

export type RestaurantStatus = 'pending' | 'approved' | 'rejected';
export type MenuStatus = 'pending' | 'approved' | 'rejected';

/**
 * Hotels (blueprint §8, §11) — Phase 5 backend contract (Lane 1 builds
 * these endpoints in parallel; the shapes below are the blueprint
 * contract, see api.ts).
 *
 * Status: pending / approved / rejected (same three states as
 * restaurants). The entity stores amenities / policies / photos as
 * jsonb — the admin list serialises amenities and photos as string
 * arrays and policies as an object; every one of them is optional
 * here, so the UI renders "not listed" instead of crashing when the
 * server omits or reshapes them.
 */
export type HotelStatus = 'pending' | 'approved' | 'rejected';

export interface Hotel {
  id: string;
  name: string;
  address: string;
  latitude?: number | string | null;
  longitude?: number | string | null;
  /** 1–5 stars; null when not set. */
  starRating?: number | null;
  /** "HH:MM" check-in / check-out times (entity check_in_time /
   * check_out_time). */
  checkInTime?: string | null;
  checkOutTime?: string | null;
  /** Amenities (Wi-Fi, pool, gym, restaurant, parking, airport
   * shuttle — blueprint §8). */
  amenities?: string[] | null;
  /** Policies (ID required at check-in, pets, smoking — §8). */
  policies?: Record<string, unknown> | null;
  photos?: string[] | null;
  status: HotelStatus;
  /** The hotel admin account (entity admin_user_id). */
  adminUserId?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

/**
 * Rooms (blueprint §8, §11): one room type of a hotel — type, size,
 * bed, max guests, price per night, photos. The entity column is
 * size_sqft; the admin field is sizeSqft.
 */
export interface Room {
  id: string;
  hotelId: string;
  /** Room type, e.g. "Standard", "Deluxe", "Suite" (§19). */
  roomType: string;
  /** Size in sq ft; null when not recorded. */
  sizeSqft?: number | null;
  /** Bed type, e.g. "King", "Queen", "Twin". */
  bedType?: string | null;
  maxGuests: number;
  pricePerNight: number;
  photos?: string[] | null;
  createdAt?: string;
  updatedAt?: string;
}

/** Payload for POST /hotels/:id/rooms. */
export interface CreateRoomInput {
  roomType: string;
  sizeSqft?: number;
  bedType?: string;
  maxGuests: number;
  pricePerNight: number;
  /** Photo URLs, one per line in the form; sent as an array. */
  photos?: string[];
}

/** Payload for PATCH /hotels/:id/rooms/:roomId — every field optional. */
export interface UpdateRoomInput {
  roomType?: string;
  sizeSqft?: number | null;
  bedType?: string | null;
  maxGuests?: number;
  pricePerNight?: number;
  photos?: string[];
}

/**
 * Room availability (blueprint §8, §11): how many rooms of one type
 * are free on one date, and the price for that date (dates may cost
 * more than the base price per night). roomsFree 0 = blocked for
 * that date (e.g. closed for renovation).
 */
export interface RoomAvailability {
  id?: string;
  roomId: string;
  /** "YYYY-MM-DD". */
  date: string;
  roomsFree: number;
  /**
   * Price for that date; null = base price per night applies. Merge
   * fix (Phase 5): the backend field is `priceForDate` — sending
   * `price` 400s under the global forbidNonWhitelisted validation
   * and reading `price` always shows the base price.
   */
  priceForDate?: number | null;
}

/** Payload for POST /hotels/:id/rooms/:roomId/availability (one date). */
export interface SetAvailabilityInput {
  date: string; // "YYYY-MM-DD"
  roomsFree: number;
  priceForDate?: number;
}

/** Payload for POST .../availability/range (a date range, inclusive). */
export interface SetAvailabilityRangeInput {
  from: string; // "YYYY-MM-DD"
  to: string; // "YYYY-MM-DD"
  roomsFree: number;
  priceForDate?: number;
}

/**
 * Hotel bookings (blueprint §8, §11) — Phase 5 backend contract.
 * Status: pending / confirmed / cancelled / no-show / completed
 * (same five states as table bookings). Payment route is the §8 open
 * question (QR-direct assumed unless Teji picks the gateway — see
 * §16 Q1): the entity stores it as a free string, so the UI shows
 * whatever the server returns and "not recorded" when it is empty.
 * Guest/hotel/room display names are optional — the entity only
 * stores ids, so the backend serialises the joined names when it
 * can, exactly like Booking.restaurantName.
 */
export type HotelBookingStatus = 'pending' | 'confirmed' | 'cancelled' | 'no-show' | 'completed';
export type HotelPaymentRoute = string;

export interface HotelBooking {
  id: string;
  customerId?: string | null;
  /** Guest name, serialised from the customer when available. */
  customerName?: string | null;
  guestName?: string | null;
  hotelId: string;
  hotelName?: string | null;
  roomId: string;
  /** Room type, serialised from the room when available. */
  roomType?: string | null;
  /** "YYYY-MM-DD". */
  checkIn: string;
  /** "YYYY-MM-DD". */
  checkOut: string;
  guests: number;
  /** Number of rooms booked. */
  rooms: number;
  totalPrice: number;
  status: HotelBookingStatus;
  /** QR-direct (assumed) or gateway — shown as returned. */
  paymentRoute?: HotelPaymentRoute | null;
  cancellationReason?: string | null;
  createdAt?: string;
  updatedAt?: string;
}


/**
 * Bookings (blueprint §11) — Phase 2 backend contract.
 * Status: pending / confirmed / cancelled / no-show / completed.
 * Channel (blueprint §3, 4 channels): direct / with_driver / with_guide /
 * company — stored on every booking. Type: GROUP / FIT.
 * Source: app / call / walk-in; a phone booking is source=call with callId.
 * Fields the contract does not guarantee are optional, so the UI renders
 * a neutral "not provided" note instead of crashing when the server
 * omits them (same convention as Restaurant/Menu above).
 */
export type BookingStatus = 'pending' | 'confirmed' | 'cancelled' | 'no-show' | 'completed';
export type BookingChannel = 'direct' | 'with_driver' | 'with_guide' | 'company';
export type BookingType = 'GROUP' | 'FIT';
export type BookingSource = 'app' | 'call' | 'walk-in';
export type DepositStatus = 'pending' | 'paid' | 'refunded';

export interface Booking {
  id: string;
  customerId?: string | null;
  /** Name shown on the row; guestName for driver/guide/company guest bookings. */
  customerName?: string | null;
  customerPhone?: string | null;
  restaurantId?: string | null;
  restaurantName?: string | null;
  /** "YYYY-MM-DD". */
  date: string;
  /** Time slot as stored, e.g. "19:30". */
  timeSlot: string;
  partySize: number;
  tableId?: string | null;
  areaPreference?: string | null;
  specialRequests?: string | null;
  status: BookingStatus;
  source?: BookingSource | null;
  channel?: BookingChannel | null;
  bookingType?: BookingType | null;
  /** GROUP only. */
  groupContactPerson?: string | null;
  /** GROUP only. */
  groupSize?: number | null;
  /** GROUP only — group rate or package menu, as set by the restaurant. */
  groupRate?: string | null;
  /** GROUP only. */
  depositAmount?: number | null;
  /** GROUP only: pending / paid / refunded. */
  depositStatus?: DepositStatus | null;
  /** GROUP only — needs restaurant approval before confirmation. */
  approvalNeeded?: boolean | null;
  /** Driver/guide who booked for their guest (channels 2–3). */
  bookedByDriverId?: string | null;
  bookedByGuideId?: string | null;
  driverName?: string | null;
  guideName?: string | null;
  /** COMPANY account that booked for its guest (channel 4). */
  bookedByCompanyId?: string | null;
  companyName?: string | null;
  /** Guest name/phone for driver/guide or company guest bookings. */
  guestName?: string | null;
  guestPhone?: string | null;
  /** Price snapshot at booking time; later menu changes never change it. */
  bookedPrice?: number | null;
  /** Bill amount (food bill) — shown in the commission view's per-driver list. */
  billAmount?: number | null;
  /** Set when booked by phone (source=call). */
  callId?: string | null;
  cancellationReason?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

/** Payload for POST /bookings (admin "New booking (by phone)"). */
export interface CreateBookingInput {
  restaurantId: string;
  guestName: string;
  guestPhone?: string;
  date: string; // "YYYY-MM-DD"
  timeSlot: string;
  partySize: number;
  channel: BookingChannel;
  bookingType: BookingType;
  /** Driver/guide/company name as typed, for channels 2–4. */
  channelPersonName?: string;
  groupContactPerson?: string;
  groupSize?: number;
  depositAmount?: number;
  specialRequests?: string;
  /** Linked call, when the booking was taken on a recorded call. */
  callId?: string;
  /** Admin-created phone bookings are always source=call (blueprint §19). */
  source: 'call';
}

/**
 * Commissions, Model A (blueprint §7 + §11): SPG's commission is a % of
 * the driver/guide's OWN fee — never the food bill. The driver/guide
 * keeps the fee and remits the commission to SPG.
 * Status: due / received / waived.
 */
export type CommissionStatus = 'due' | 'received' | 'waived';

export interface Commission {
  id: string;
  /** Driver/guide trip id (dg_booking_id). */
  tripId?: string | null;
  /** Booking ref of the guest booking this commission relates to, if any. */
  bookingId?: string | null;
  driverId?: string | null;
  guideId?: string | null;
  /** 'driver' | 'guide' — whichever side earned it. */
  personType?: 'driver' | 'guide' | null;
  personName?: string | null;
  /** The driver/guide's own fee — the commission base, NOT the food bill. */
  fee: number | null;
  /** Percent, e.g. 10 means 10% (whatever the API returns — never invented). */
  commissionRate: number | null;
  commissionDue: number | null;
  status: CommissionStatus;
  /**
   * The remittance for this commission, when the driver/guide has remitted
   * (GET /commissions embeds it; there is no separate remittances list
   * endpoint in the Phase 2 contract — see listCommissions below).
   */
  remittance?: Remittance | null;
  createdAt?: string;
  updatedAt?: string;
}

/**
 * Remittances, Model A (blueprint §7 + §11): the driver/guide remits the
 * commission to SPG (bank transfer/UPI) and records the bank reference.
 * Status: due / approved / received. SPG never pays drivers/guides.
 */
export type RemittanceStatus = 'due' | 'approved' | 'received';

export interface Remittance {
  id: string;
  commissionId?: string | null;
  driverId?: string | null;
  guideId?: string | null;
  personType?: 'driver' | 'guide' | null;
  personName?: string | null;
  amount: number | null;
  /** Bank reference the driver/guide got when remitting. */
  bankRef?: string | null;
  status: RemittanceStatus;
  remittedAt?: string | null;
  approvedAt?: string | null;
  createdAt?: string;
}

/**
 * Commission settings (GET /commissions/settings). The rate is set by
 * super admin — the rate-setting UI lives with the admin settings service
 * in a later phase; this panel only DISPLAYS the rate the API returns.
 * Null = no rate configured yet; the UI must say so, never invent one.
 */
export interface CommissionSettings {
  /** Percent, e.g. 10 means 10% of the driver/guide's own fee. */
  commissionRate: number | null;
  updatedAt?: string | null;
}

export interface OperatingHour {
  dayOfWeek: number; // 0 = Sunday … 6 = Saturday
  openTime: string; // "HH:MM"
  closeTime: string; // "HH:MM", may be past midnight (e.g. 01:00)
  isClosed: boolean;
}

export interface Restaurant {
  id: string;
  name: string;
  address: string;
  /** Phase 0 stores cuisine as one varchar, seed arrays joined with ", ". */
  cuisine: string;
  /** Single integer (seed range's minimum); null when not set. */
  priceForTwo: number | null;
  rating: string | number | null;
  status: RestaurantStatus;
  photos?: string[];
  latitude?: number | string | null;
  longitude?: number | string | null;
  /** Included when the admin endpoint serialises the relation. */
  operatingHours?: OperatingHour[];
  /** The restaurant's booking-call pooled number (entity pooled_number).
   * Null until the super admin assigns one (§5). */
  pooledNumber?: string | null;
  /** Licence numbers/expiries (entity fssai_licence_no / fssai_expiry /
   * liquor_licence_no / liquor_expiry, blueprint §11). The admin list
   * may omit them — the launch dashboard shows "not provided" then. */
  fssaiLicenceNo?: string | null;
  fssaiExpiry?: string | null;
  liquorLicenceNo?: string | null;
  liquorExpiry?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export type MenuType = 'fixed_price' | 'a_la_carte';

export interface SetMenuDish {
  dishName: string;
  dishOrder: number;
}

export interface Menu {
  id: string;
  type: MenuType;
  /** 'food' | 'beverages' (entity enum). */
  category: string;
  /** Fixed-price: the set name. A-la-carte: the item name. */
  name: string;
  description?: string | null;
  /** null = placeholder, price not set yet. Never invent a price. */
  price: number | null;
  veg?: boolean | null;
  available?: boolean;
  timings?: string | null;
  photoUrl?: string | null;
  status: MenuStatus;
  /** Fixed-price only. */
  dishes?: SetMenuDish[];
  restaurantId?: string;
  restaurantName?: string;
}

/**
 * Payments, QR-direct (blueprint §6 + §11): the customer pays the
 * restaurant's own UPI QR; the app only records the payment — amount,
 * 12-digit UTR, time, booking, restaurant, customer — and the restaurant
 * confirms receipt. Typing a UTR does NOT prove the payment happened;
 * nothing at launch checks it against UPI/NPCI. The only real check is
 * the restaurant confirming receipt (blueprint §6).
 * Status: pending / confirmed / disputed / refunded (entity enum).
 * Settlement: PENDING → CONFIRMED → RECONCILED; CONFIRMED means the
 * restaurant manually confirmed receipt, not automated verification.
 * Fields the contract does not guarantee are optional, so the UI renders
 * a neutral "not provided" note instead of crashing when the server
 * omits them (same convention as Booking above).
 */
export type PaymentStatus = 'pending' | 'confirmed' | 'disputed' | 'refunded';
export type SettlementStatus = 'PENDING' | 'CONFIRMED' | 'RECONCILED';

export interface Payment {
  id: string;
  bookingId: string;
  restaurantId: string;
  restaurantName?: string | null;
  customerId?: string | null;
  /** Name shown on the row; the customer who paid. */
  customerName?: string | null;
  /** Full bill amount (gross_amount); amount is the amount recorded. */
  amount: number | null;
  grossAmount?: number | null;
  /** Always 'UPI' at launch — no gateway, no cards, no wallet (§6). */
  method?: string | null;
  /** 12-digit UPI reference — a record to check against the bank
   * statement, not proof by itself. */
  utr?: string | null;
  /** Payment screenshot (sensitive PII — encrypted at rest, access
   * controlled; only the restaurant involved + super admins). */
  screenshotUrl?: string | null;
  status: PaymentStatus;
  settlementStatus?: SettlementStatus | null;
  /** ISO datetime the payment was recorded. */
  recordedAt?: string | null;
  confirmedAt?: string | null;
  createdAt?: string;
}

/**
 * One disputed payment as the server returns it — GET /admin/disputes
 * (verified Lane 2 endpoint, merge check Dec 4 2026). The payment row
 * is the RAW entity: no restaurantName/customerName enrichment (those
 * come from the payments list, not this endpoint), so the UI shows
 * "not recorded" for them. The resolution never decides who is right
 * — it only records the super admin's note.
 */
export interface DisputeView {
  payment: Payment;
  evidence: { utr: string | null; screenshotUrl: string | null };
  booking: Booking | HotelBooking | null;
  bookingKind: 'restaurant' | 'hotel' | null;
  resolution: { note: string | null; resolvedAt: string | null; resolvedBy: string | null };
}

/**
 * Daily totals for a restaurant (blueprint §10: restaurant admin "see
 * daily totals"; super admin "daily/weekly/monthly totals").
 * recorded = sum of all payments recorded that day;
 * confirmed = sum of payments the restaurant confirmed received;
 * remaining = recorded − confirmed (pending + disputed, i.e. money
 * recorded but not yet confirmed in the restaurant's bank account).
 */
export interface PaymentSummary {
  recordedTotal: number;
  confirmedTotal: number;
  remainingTotal: number;
  recordedCount: number;
  confirmedCount: number;
  pendingCount: number;
  disputedCount: number;
}

/** GET /bookings/:id/payments returns the list + its summary. */
export interface BookingPayments {
  payments: Payment[];
  summary: PaymentSummary;
}

/**
 * Call log (blueprint §5 + §11): every booking call goes through the SPG
 * pooled number, is recorded (after the consent message plays), and is
 * logged — caller (masked), restaurant, start time, duration, recording
 * URL, booking ID if linked, outcome (connected / missed / voicemail).
 * The entity enum is connected/missed only; voicemail is in the
 * blueprint's call-log fields, so the UI accepts it too.
 */
export type CallOutcome = 'connected' | 'missed' | 'voicemail';

export interface CallLog {
  id: string;
  /** Caller phone, masked where possible — never a full number. */
  callerPhoneMasked?: string | null;
  restaurantId: string;
  restaurantName?: string | null;
  bookingId?: string | null;
  /** The pooled number the customer dialled. */
  pooledNumberUsed?: string | null;
  /** ISO datetime the call started. */
  startTime?: string | null;
  durationSeconds?: number | null;
  /** Null until a real telephony provider is live — the UI must say
   * "recording not available yet", never render a broken link. */
  recordingUrl?: string | null;
  outcome: CallOutcome;
  createdAt?: string;
}

/**
 * Pooled-number assignment (blueprint §5): one pooled number per
 * restaurant for booking calls, and a SEPARATE number for support calls
 * — they never mix. The Phase 2 restaurant entity has only one
 * `pooled_number` column (the booking number); the support number has no
 * column yet — see the assign endpoint note in api.ts.
 */
export interface PooledNumberAssignment {
  restaurantId: string;
  restaurantName?: string | null;
  /** The restaurant's booking-call pooled number (entity pooled_number). */
  bookingNumber?: string | null;
  /** Separate support-call number — null until assigned. */
  supportNumber?: string | null;
}

/** Payload for POST /admin/restaurants/:id/pooled-numbers. */
export interface AssignPooledNumbersInput {
  /** Booking-call pooled number. */
  bookingNumber: string;
  /** Support-call pooled number — must differ from the booking number. */
  supportNumber: string;
}

/**
 * Reviews (blueprint §4, §10, §11): customers rate and review after a
 * visit; the restaurant can reply. `reply` is the restaurant/hotel
 * reply stored on the review. There is NO flag/hide endpoint in the
 * Phase 4 backend contract — flagging is a local admin-only marked
 * state in the UI (see ReviewsModeration); it is never sent to the
 * backend and must not be presented as a stored moderation action.
 */
export type ReviewTarget = 'restaurant' | 'hotel' | 'driver' | 'guide';

export interface Review {
  id: string;
  customerId?: string | null;
  customerName?: string | null;
  restaurantId?: string | null;
  restaurantName?: string | null;
  hotelId?: string | null;
  driverId?: string | null;
  guideId?: string | null;
  /** 1–5. */
  rating: number;
  text?: string | null;
  photos?: string[] | null;
  /** Reply from the restaurant/hotel (blueprint §11). */
  reply?: string | null;
  createdAt?: string;
}

/**
 * Walk-ins (blueprint §4, §10, §11): live waitlist. Status enum is
 * waiting / called / ready / seated / left / expired (entity enum).
 * `calledAt` is set when the party is called; the table-ready
 * countdown runs from it (see format.ts tableReadyMinutesLeft).
 */
export type WalkinStatus = 'waiting' | 'called' | 'ready' | 'seated' | 'left' | 'expired';

export interface Walkin {
  id: string;
  customerId?: string | null;
  customerName?: string | null;
  restaurantId: string;
  restaurantName?: string | null;
  partySize: number;
  waitlistNumber: number;
  /** Estimated wait in minutes, as stored (may be null). */
  estimatedWaitMinutes?: number | null;
  status: WalkinStatus;
  joinedAt: string;
  calledAt?: string | null;
  seatedAt?: string | null;
}

/**
 * Paginated list — the backend list envelope (TransformInterceptor
 * wraps every success as { success, data }): data is
 * { items, meta: { page, limit, total, totalPages } } for paginated
 * lists (public discovery proves this shape). Admin lists built in
 * Phases 1–3 return a BARE ARRAY in data instead — see parsePaginated
 * in format.ts, which accepts both and never crashes on either.
 */
export interface ListMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedList<T> {
  items: T[];
  meta: ListMeta;
}

/**
 * Audit — data health (blueprint §14 Phase 4, §20).
 * GET /admin/audit/data-health — verified against Lane 2's audit
 * service (merge fix, Phase 4): `checks` maps each orphan check to
 * its count + sample ids (max 10). There is no `issues` list and the
 * endpoint does NOT report retention days (§16 Q4 is still open —
 * the panel shows the fallback retention text instead).
 */
export interface OrphanCheck {
  count: number;
  sampleIds: string[];
}

export interface DataHealth {
  checkedAt: string;
  checks: Record<string, OrphanCheck>;
}

/** One security self-check (GET /admin/audit/security, Lane 2). */
export type SecurityCheckStatus = 'pass' | 'fail' | 'manual' | 'unknown';

export interface SecurityCheckItem {
  id: string;
  name: string;
  status: SecurityCheckStatus;
  detail?: string | null;
}

/** One registered route in the security inventory. */
export interface RouteReport {
  method: string;
  path: string;
  guarded: boolean;
  guards: string[];
}

export interface SecurityAudit {
  generatedAt: string;
  routeCount: number;
  guardedCount: number;
  routes: RouteReport[];
  missingGuard: RouteReport[];
  rateLimiting: {
    global: string;
    otpSend: string;
    otpVerify: string;
    bookingCreate: string;
  };
  jwt: {
    accessExpiresIn: string;
    refreshExpiresIn: string;
    note: string;
  };
}

/**
 * Worker job log (blueprint §20.1: every job writes a log row — job,
 * trigger, action, outcome). GET /admin/audit/worker-logs (Lane 2,
 * merge fix: the path is plural and the response is a bare array,
 * newest first). `outcome` is displayed as returned ('success' /
 * 'failed' / …) — never mapped to a prettier word the backend did
 * not say. The run time is `createdAt` (worker_logs.created_at).
 */
export type WorkerJobOutcome = string;

export interface WorkerJobLog {
  id: string;
  job: string;
  trigger?: string | null;
  action?: string | null;
  outcome: WorkerJobOutcome;
  createdAt?: string | null;
  detail?: string | null;
}

/** One licence expiry, derived client-side from restaurant records
 * (entity fields fssai_expiry / liquor_expiry, blueprint §11). */
export type LicenceType = 'FSSAI' | 'Liquor';

export interface LicenceExpiry {
  restaurantId: string;
  restaurantName: string;
  licenceType: LicenceType;
  licenceNo?: string | null;
  expiry: string;
}

/** Phase 0 envelope (TransformInterceptor): every success is { success, data }. */
export interface ApiSuccess<T> {
  success: true;
  data: T;
}

export interface ApiFailure {
  success: false;
  error: { message: string; code?: string };
}

export type ApiEnvelope<T> = ApiSuccess<T> | ApiFailure;

export interface AdminLoginData {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
  userId: string;
  role: string;
  totpRequired: boolean;
}

// ---------------------------------------------------------------------------
// Phase 6 — advanced admin (blueprint §4, §7, §9, §10, §14 items 11–13).
// Pure shapes for the Lane 4 screens. Every endpoint below is a Lane 1 /
// Lane 2 contract that does NOT exist in the Phase 5 base yet — see api.ts
// for the per-endpoint assumption notes. Fields the contract does not
// guarantee are optional, so the UI renders "not provided" instead of
// crashing when the server omits them (the Phase 1 convention).
// ---------------------------------------------------------------------------

/**
 * Driver/guide verification (§7, §10, §11): every driver/guide must
 * upload a government ID and (drivers) a driving licence + vehicle
 * papers; super admin verifies before they can take bookings. The
 * `drivers`/`guides` entities store `idVerified` (boolean) + a
 * `status` (active/suspended) — they have NO verification-status
 * column, so `verificationStatus` here is what Lane 1's list
 * endpoint reports (assumed) and the UI derives 'pending' from
 * `idVerified === false` when the server omits it.
 */
export type VerificationStatus = 'pending' | 'verified' | 'rejected';
export type BackgroundCheck = 'yes' | 'no' | 'pending';

/**
 * Raw driver/guide row from GET /drivers?scope=all / /guides?scope=all
 * (super admin only, bare array). Phone arrives UNMASKED — the panel
 * masks it client-side before display (see profileRowToVerifiedPerson).
 * The server stores no verification-status column: 'rejected' is a
 * suspended profile, derived client-side.
 */
export interface DriverGuideRow {
  id: string;
  userId?: string | null;
  name: string;
  photoUrl?: string | null;
  phone?: string | null;
  vehicleMake?: string | null;
  vehicleModel?: string | null;
  vehicleNumber?: string | null;
  licenceNumber?: string | null;
  licenceExpiry?: string | null;
  insuranceExpiry?: string | null;
  languages?: string[] | null;
  areas?: string[] | null;
  rate?: number | null;
  upiId?: string | null;
  idVerified?: boolean;
  backgroundCheck?: BackgroundCheck | null;
  rating?: string | number | null;
  tripsCompleted?: number | null;
  status?: 'active' | 'suspended' | null;
  verificationNote?: string | null;
  createdAt?: string;
}

export interface VerifiedPerson {
  id: string;
  kind: 'driver' | 'guide';
  name: string;
  /** Photo URL — shown only when the server returns a renderable URL. */
  photoUrl?: string | null;
  /** Phone is hidden/masked across roles — never a full number. */
  phoneMasked?: string | null;
  /** Driver only: make/model/number. */
  vehicleMake?: string | null;
  vehicleModel?: string | null;
  vehicleNumber?: string | null;
  /** Driver only. */
  licenceNumber?: string | null;
  /** Driver only, "YYYY-MM-DD". */
  licenceExpiry?: string | null;
  /** Driver only, "YYYY-MM-DD" — lapsed insurance blocks new trips (§7). */
  insuranceExpiry?: string | null;
  /** Guide only. */
  languages?: string[] | null;
  areas?: string[] | null;
  rate?: number | null;
  idVerified: boolean;
  backgroundCheck?: BackgroundCheck | null;
  rating?: string | number | null;
  tripsCompleted?: number | null;
  status?: 'active' | 'suspended' | null;
  /** Assumed Lane 1 field — derived from idVerified when omitted. */
  verificationStatus?: VerificationStatus | null;
  rejectionReason?: string | null;
  createdAt?: string;
}

/** Payload for POST /admin/drivers/:id/reject (and the guide twin). */
export interface RejectVerificationInput {
  reason: string;
}

/**
 * Offers (§14 item 12, §11 `offers` table): flat % / flat amount /
 * happy hour / prebook. `value` arrives as a decimal string from the
 * entity — the UI accepts string or number and never invents a value.
 * `repeatCustomer` is the Lane 2 repeat-customer flag (assumed field
 * on the offer row; omitted = a normal offer).
 */
export type OfferType = 'flat_pct' | 'flat_amt' | 'happy_hour' | 'prebook';
export type OfferStatus = 'active' | 'inactive';

export interface Offer {
  id: string;
  restaurantId: string;
  restaurantName?: string | null;
  type: OfferType;
  value: number | string;
  /** "YYYY-MM-DD". */
  validFrom: string;
  /** "YYYY-MM-DD". */
  validTo: string;
  terms?: string | null;
  status: OfferStatus;
  /** Repeat-customer offer (Lane 2 flag, assumed). */
  repeatCustomer?: boolean | null;
  createdAt?: string;
  updatedAt?: string;
}

/** Payload for POST /admin/offers. */
export interface CreateOfferInput {
  restaurantId: string;
  type: OfferType;
  value: number;
  validFrom: string; // "YYYY-MM-DD"
  validTo: string; // "YYYY-MM-DD"
  terms?: string;
  repeatCustomer?: boolean;
}

/** Payload for PATCH /admin/offers/:id — every field optional. */
export interface UpdateOfferInput {
  type?: OfferType;
  value?: number;
  validFrom?: string;
  validTo?: string;
  terms?: string | null;
  repeatCustomer?: boolean;
}

/**
 * Handicrafts (§4, §11, §19): stores, item catalog, partner
 * discounts. Field names are the schema-mapping.md entity columns.
 */
export type HandicraftStoreStatus = 'pending' | 'approved' | 'rejected';

export interface HandicraftStore {
  id: string;
  name: string;
  address: string;
  latitude?: number | string | null;
  longitude?: number | string | null;
  photos?: string[] | null;
  /** Owner contact is hidden — never shown in full. */
  ownerContactMasked?: string | null;
  status: HandicraftStoreStatus;
  adminUserId?: string | null;
  rejectionReason?: string | null;
  createdAt?: string;
}

export interface HandicraftItem {
  id: string;
  storeId: string;
  name: string;
  description?: string | null;
  price: number | null;
  photo?: string | null;
  stock?: number | null;
  available?: boolean | null;
}

export type PartnerDiscountType = 'flat_pct' | 'flat_amt';

export interface PartnerDiscount {
  id: string;
  storeId: string;
  type: PartnerDiscountType;
  value: number | null;
  terms?: string | null;
  validFrom?: string | null;
  validTo?: string | null;
  redemptions?: number | null;
  status?: string | null;
}

/**
 * Notification templates + budgets (§9, §19): every message is a
 * stored template with {placeholders}; WhatsApp templates need Meta
 * approval before use, and again after any edit. Super admin sets a
 * monthly budget for WhatsApp and SMS; at 80% used the app falls back
 * to push + email and alerts the super admin. In the Phase 5 base the
 * templates are CODE constants (modules/notifications/templates.ts)
 * and no budget exists anywhere — the endpoints below are assumed
 * (see api.ts) and NO Phase 6 lane owns them in schema-mapping.md,
 * so the UI must show "not available yet" instead of faking data.
 */
export type NotificationChannel = 'push' | 'whatsapp' | 'sms' | 'email';

export interface NotificationTemplate {
  key: string;
  text: string;
  /** Channels this template is used on, when the server reports them. */
  channels?: NotificationChannel[] | null;
  updatedAt?: string | null;
}

/** Payload for PATCH /admin/notifications/templates/:key. */
export interface UpdateTemplateInput {
  text: string;
}

/** Monthly budgets (₹) + how much of each is used, when reported. */
export interface NotificationBudgets {
  whatsappMonthly: number | null;
  smsMonthly: number | null;
  pushMonthly?: number | null;
  emailMonthly?: number | null;
  whatsappUsed?: number | null;
  smsUsed?: number | null;
  pushUsed?: number | null;
  emailUsed?: number | null;
}

/** Payload for PATCH /admin/notifications/budgets — every field optional. */
export interface UpdateBudgetsInput {
  whatsappMonthly?: number;
  smsMonthly?: number;
  pushMonthly?: number;
  emailMonthly?: number;
}

/** One channel's delivery numbers (analytics + notifications screen). */
export interface ChannelDelivery {
  channel: NotificationChannel;
  sent: number;
  delivered: number;
  failed: number;
  /** 0–100 when the server reports it; derived otherwise. */
  deliveryRate?: number | null;
}

/**
 * Analytics dashboard (§14 item 13): bookings, revenue, occupancy,
 * call volumes, notification delivery rates. Super-admin view +
 * restaurant-admin scoped view (the 'me' resolution). Every figure is
 * optional — the UI shows "not reported" for a figure the endpoint
 * omits instead of inventing it.
 */
export interface AnalyticsSummary {
  from: string; // "YYYY-MM-DD"
  to: string; // "YYYY-MM-DD"
  restaurantId?: string | null;
  restaurantName?: string | null;
  bookings?: number | null;
  bookingsConfirmed?: number | null;
  bookingsCancelled?: number | null;
  revenueRecorded?: number | null;
  revenueConfirmed?: number | null;
  /** 0–100. */
  occupancyPct?: number | null;
  /** Room-nights booked / available, when the server reports them. */
  roomNightsBooked?: number | null;
  roomNightsAvailable?: number | null;
  callsTotal?: number | null;
  callsConnected?: number | null;
  callsMissed?: number | null;
  notifications?: ChannelDelivery[] | null;
}

/**
 * The nested shape GET /admin/analytics/overview returns (verified
 * Lane 2 endpoint, merge check Dec 4 2026). The panel flattens it
 * into AnalyticsSummary via analyticsOverviewToSummary (format.ts):
 * revenue is confirmed-only (no recorded total), occupancy is the
 * combined tables+rooms rate, and notifications are an aggregate
 * delivery rate, not per-channel — so those Summary fields stay null.
 */
export interface AnalyticsOverview {
  scope?: string;
  range?: { from: string; to: string };
  bookings?: {
    total: number;
    byStatus: Record<string, number>;
    trend?: Array<{ date: string; count: number }>;
  };
  revenue?: { totalConfirmed: number; confirmedCount: number; currency?: string };
  occupancy?: {
    tables: { total: number; booked: number; rate: number };
    rooms: { total: number; booked: number; rate: number };
  };
  calls?: { total: number; byOutcome: Record<string, number> };
  notifications?: { total: number; delivered: number; deliveryRate: number };
}

/**
 * One reports row (§14 item 11): payments for one restaurant on one
 * day, aggregated client-side from the verified payment endpoints
 * (see getPaymentsReport in api.ts — there is no server reports
 * endpoint in the Phase 5 base).
 */
export interface ReportRow {
  /** "YYYY-MM-DD". */
  date: string;
  restaurantId: string;
  restaurantName: string;
  recordedTotal: number;
  confirmedTotal: number;
  paymentCount: number;
  /** confirmedTotal / confirmedCount, null when nothing confirmed. */
  averageBill: number | null;
  /** Count of payments per method, e.g. { UPI: 12 }. */
  methodSplit: Record<string, number>;
  disputedCount: number;
  disputedTotal: number;
}
