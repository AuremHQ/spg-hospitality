# SPG Hospitality — Backend Migration Runbook (INTERNAL WORKING FILE)

> Lane B working file. NOT user-facing. Do NOT run any of this against a
> real database until Teji gives an explicit GO for that step.
> All commands run from the **real backend directory** (the Phase 6 backend),
> NOT from this lane copy (`pwa-lane-b/` is a read-only-ish scratch copy for
> testing only — its `node_modules` is a symlink to the Phase 6 backend).
> Status Dec 5, 2026: 40 migrations exist and COMPILE (`npx tsc --noEmit`
> exit 0, `npm run build` OK, 64 suites / 597 tests pass). They have NEVER
> been run against a real Postgres. This runbook is compile-verified only.

## 0. Pre-flight checks (do these first, every time)

1. `.env` present and filled: `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`,
   `JWT_REFRESH_SECRET` are required — the server refuses to start without
   them (verified: `Missing required environment variables: DATABASE_URL,
   REDIS_URL, JWT_SECRET, JWT_REFRESH_SECRET`).
   `OTP_PEPPER` is NOT fail-fast (defaults to `change-me-in-production`) —
   set a real random value before going live.
2. Postgres reachable from the deploy host:
   `pg_isready -d "$DATABASE_URL"` (or `psql "$DATABASE_URL" -c 'SELECT 1'`).
   `DATABASE_SSL=true` in `.env` if the host requires TLS
   (data-source honours `DATABASE_SSL === 'true'`).
3. Redis up: `redis-cli -u "$REDIS_URL" ping` → `PONG`.
   Without Redis the app still boots, but the BullMQ worker scheduler /
   processor stay disabled and OTP uses the in-memory store only if
   configured that way (production path uses Redis).
4. Backup taken FIRST: `pg_dump "$DATABASE_URL" -Fc -f spg-backup-$(date +%F-%H%M).dump`
   and confirm the file is non-empty. Keep the previous dump too.
5. Confirm you are on the right database (no prod/staging mix-up):
   `psql "$DATABASE_URL" -c 'SELECT current_database();'`.
6. `synchronize` is `false` in both `src/database/data-source.ts` and
   `src/app.module.ts` — schema changes come ONLY from migrations.

## 1. Run migrations (creates/updates all tables)

```bash
cd <backend-dir>          # real backend, e.g. phase-6/backend
npm run migration:run     # = typeorm-ts-node-commonjs migration:run -d src/database/data-source.ts
```

- Applies all 40 pending migrations in `src/database/migrations/` in order.
- Verify afterwards: `psql "$DATABASE_URL" -c 'SELECT count(*) FROM migrations;'`
  should show 40 rows, and `\dt` should list the §11 tables.
- If a migration fails halfway, STOP. Do not re-run blindly — inspect the
  error, restore from the backup if the schema is half-applied, then retry.

## 2. Seed (AFTER migrations, in this order)

```bash
npm run seed              # src/database/seeds/seed.ts — core seed (incl. super admin from SUPER_ADMIN_EMAIL / SUPER_ADMIN_PASSWORD in .env; 12+ char password)
npm run seed:discovery    # src/database/seeds/seed-discovery.ts — discovery seed data
npm run seed:hotels       # src/database/seeds/seed-hotels.ts — hotel seed data
```

- Order matters: migrate → seed → seed:discovery → seed:hotels.
- Seeds are idempotent-ish (check each script before re-running; do not run
  seed twice against the same DB without confirming it upserts/skips).
- Seed data note: restaurant dish names/prices in seed data are PLACEHOLDER /
  unpriced — real menus, prices, QR codes and photos must come from the
  restaurants before launch.

## 3. Rollback (if a migration must be undone)

```bash
npm run migration:revert  # = typeorm-ts-node-commonjs migration:revert -d src/database/data-source.ts
```

- Reverts exactly ONE migration (the most recent). Repeat the command once
  per migration to undo more.
- Reverting drops/undoes that migration's schema change — data in the
  affected tables can be lost. Restore from the pre-flight `pg_dump` if
  anything looks wrong; do not improvise manual DDL on prod.
- Never edit an already-run migration — add a new one instead
  (`npm run migration:generate`).

## 4. Post-migration smoke checks

1. `NODE_ENV=production node dist/main` boots (after `npm run build`).
2. `GET https://api.spghospitality.com/api/v1/health` → `{"status":"ok","checks":{"database":"ok","redis":"ok"}}`
   (also `GET /api/v1/health/ready` — same checks).
3. `POST /api/v1/auth/send-otp` returns ok — NOTE: OTP SMS is a STUB until
   MSG91 + DLT are wired (see stub inventory in the Lane B report). Do not
   treat an "ok" response as proof a real SMS was sent.

## Known gaps at runbook time (Dec 5, 2026)

- Migrations compile but have never executed against real Postgres.
- OTP SMS, telephony, WhatsApp/SMS/email notifications are stubs.
- Hotel GST rate is a hardcoded `TAX_RATE = 0` in
  `src/modules/hotels/logic/pricing.ts` — Teji must set the real rate.
- No profile create/update endpoint — only `GET /api/v1/users/me`.
