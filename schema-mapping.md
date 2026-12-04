# Phase 6 — schema mapping + scope (FINAL phase)

Base: Phase 5 master `5618973` (backend 453 tests, admin typecheck clean).
Blueprint §14 items 9, 11, 12, 13, 14 (product Phase 2 minus hotels, which Phase 5 did).

## Scope

1. **Drivers/guides (§7, §11)** — profiles (CRUD, verification: govt ID, licence, vehicle papers,
   insurance expiry blocks bookings), book-for-guest flow (dg bookings: date/time/pickup/drop or
   area/duration, price, commission), live location sharing (consent-gated), trip status machine
   (pending/assigned/en route/arrived/completed/cancelled), customer rates driver/guide, in-trip SOS,
   contact via pooled numbers (never direct numbers).
2. **Commissions/remittances, Model A (§7)** — commission = % of the driver/guide's own fee
   (NOT the food bill). Rate comes from the existing commissions settings
   (`GET/PATCH /commissions/settings`) — do NOT hardcode a %. Remittance: driver/guide records
   bank ref → super admin approves → received; overdue flags. Remittance period (weekly/monthly)
   is a setting, default weekly — §16 Q2 (rate %) and Q3 (schedule) are still OPEN with Teji.
3. **Advanced admin (§10, §14 item 11)** — reports (payments per restaurant/day, average bill,
   method split, disputed), disputes view (shows evidence: UTR + screenshot; app does NOT decide
   who is right), notification templates + budgets management, remittance approvals.
4. **Offers & loyalty (§14 item 12)** — offers management (create/update/expire; flat % / flat
   amount / happy hour / prebook; uses existing `Offers` table + `offer` entity), repeat-customer
   offers, referral (code per user, record referral at signup, reward as an offer). Do NOT invent
   a loyalty-points currency — the blueprint does not specify one.
5. **Analytics dashboard (§14 item 13)** — bookings, revenue, occupancy, call volumes,
   notification delivery rates. Super-admin view + restaurant-admin scoped view.
6. **Handicrafts (§4, §11, §19)** — stores (listings + approval), item catalog, partner discounts
   (flat % / flat amount, redemptions count). NEW entities (see below).

## What already exists (do NOT rebuild)

- Entities (Phase 0): `drivers`, `guides`, `driver-guide-booking`, `commission`, `remittance`,
  `offer`, `promo-banner` — tables exist, but NO module exposes drivers/guides/dg-bookings/
  remittances yet. Commissions controller today: `GET settings`, `PATCH settings`, `GET list`,
  `POST :id/approve`, `POST :id/waive` only.
- `commission` entity: `trip_id`, `driver_id`/`guide_id` (nullable), `fee`, `commission_rate`
  (decimal 5,2), `commission_due`, `status` enum due/received/waived.
- `driver-guide-booking` entity: `customer_id`, `driver_id`/`guide_id` (nullable),
  `type` enum driver/guide, `date`, `time_slot`, `pickup_point`, `drop_point`, `area`,
  `duration_minutes`, `price`, `commission_amount`, `status` (check the entity for the enum).
- `remittance` entity: `commission_id`, `amount`, `bank_ref`, `status` due/approved/received,
  `remitted_at`, `approved_at`.
- Notifications templates exist (`modules/notifications/templates.ts`); admin has no template/budget UI.
- Payments have `status` pending/confirmed/disputed/refunded; admin PaymentsQueue exists (Phase 3).
- Reviews: `review` entity already allows `driver/guide_id` as the reviewed subject.

## New entities (Lane 2 only)

- `handicraft_stores`: id, name, address, lat/long, photos, owner contact (hidden),
  status pending/approved/rejected, admin_user_id.
- `handicraft_items`: id, store_id, name, description, price, photo, stock, available.
- `partner_discounts`: id, store_id, type (flat_pct/flat_amt), value, terms, valid_from/to,
  redemptions count, status.
- `referrals`: id, referrer_user_id, referred_user_id, code, status (pending/rewarded),
  reward_offer_id (nullable), created_at.
- Loyalty: NO new currency table. Repeat-customer offers are `Offers` rows with a
  `repeat_customer` flag/target (extend the `offer` entity if needed — Lane 2 only).

## Migration numbers (no collisions — Phase 4 lesson)

- Last Phase 5 migration: `1760000000032`.
- Lane 1 (drivers backend): `1760000000033`–`1760000000039`.
- Lane 2 (offers/loyalty/analytics/reports/disputes/handicrafts backend): `1760000000040`–`1760000000049`.
- Lane 3 (app) and Lane 4 (admin): no migrations.

## Wire rules (lessons from Phases 1/3/4/5 — merge checks these field-by-field)

- All backend responses are wrapped `{success, data}` by `TransformInterceptor`.
- Customer-facing list endpoints return `data: {items, meta}` with
  `meta: {total, page, limit}`. Admin list endpoints return a BARE array.
- Dates are calendar dates: use UTC getters for date-only strings (Phase 5 lesson — local
  getters shifted a UTC-midnight date to the previous day in EST and failed a test).
- New restaurant-scoped endpoints must resolve literal `'me'` via the shared resolver
  (Phase 4 fix — see how `modules/calls/calls.service.ts` does it). New endpoints must
  resolve `'me'` the same way.
- Disputes: the API shows evidence only; it never decides who is right.
- Money: the app NEVER holds customer money. Driver/guide fee is paid direct (their own UPI
  in-app, or cash). SPG commission is remitted BY the driver/guide TO SPG (Model A).
- Phone numbers are masked/hidden across roles; contact goes through the pooled numbers.
- Seed data: placeholders ONLY, clearly labelled, never real names/phones. Optional.

## Lane file ownership (no overlaps)

- Lane 1 (backend drivers): `backend/src/modules/drivers/**` (new), `backend/src/modules/commissions/**`
  (extend: remittance submit/approve/overdue + trip endpoints), entities driver/guide/dg-booking/
  commission/remittance (edit only if a column is missing), migrations 0033–0039.
- Lane 2 (backend offers/loyalty/analytics/reports/disputes/handicrafts): `backend/src/modules/offers/**`,
  `backend/src/modules/loyalty/**`, `backend/src/modules/analytics/**`, `backend/src/modules/reports/**`,
  `backend/src/modules/disputes/**`, `backend/src/modules/handicrafts/**` (all new), NEW entities above,
  `offer` entity extension only, migrations 0040–0049.
- Lane 3 (app): `app/lib/**`, `app/test/**` only. Never touch `backend/`.
- Lane 4 (admin): `backend/admin/src/**` only. Never touch `backend/src/`.
- `backend/src/app.module.ts`: both backend lanes register their modules there — make minimal edits
  (one import line + one array entry each, at the end of the lists). The coordinator resolves
  any conflict at merge; do NOT reformat the file.
