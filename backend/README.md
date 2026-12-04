# SPG Hospitality backend (Phase 0)

NestJS + TypeScript + PostgreSQL. REST API v1. See the repo README for the full picture.

## Run locally

```bash
cp .env.example .env   # fill in the required keys
docker compose up      # from the repo root — Postgres 16 + Redis 7
npm install
npm run migration:run
npm run seed           # creates the super admin from SUPER_ADMIN_* in .env
npm run start:dev
```

Health: `GET http://localhost:3000/api/v1/health`

## Scripts

| Script | What it does |
|---|---|
| `npm run start:dev` | Dev server with watch |
| `npm run build` | Production build to `dist/` |
| `npm run test` | Jest unit + e2e tests |
| `npm run lint` / `npm run typecheck` | ESLint (no `any`) + `tsc --noEmit` |
| `npm run migration:run` | Run all §11 migrations |
| `npm run seed` | Seed the super admin (env only, prints the 2FA URL once) |

## Auth

- Customers: OTP — `POST /api/v1/auth/send-otp`, then `POST /api/v1/auth/verify-otp`
  (6 digits, 10-min life, 5 tries, 30-min lock). JWT + refresh, device binding.
- Admins: `POST /api/v1/auth/admin/login` (email + password; super admin also needs a 2FA/TOTP code).

## What is NOT built yet (Phase 0)

No bookings, payments, telephony, restaurant content, or admin screens beyond
super-admin login + health. SMS/email/WhatsApp are stubs until Phase 4.
