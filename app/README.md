# SPG Hospitality — Flutter PWA (Phase 0)

Delhi restaurant + hotel booking app. **Phase 0 only:** OTP sign-in, home
screen, notifications screen with bell + beep. Nothing else is built yet.

## How to run

```bash
flutter pub get
flutter run -d chrome --dart-define API_BASE_URL=http://localhost:3000/api/v1
```

`API_BASE_URL` defaults to `http://localhost:3000/api/v1` when the
`--dart-define` flag is not given. Point it at the NestJS backend
(`../spg-backend/`).

Production web build:

```bash
flutter build web --dart-define API_BASE_URL=https://<your-backend>/api/v1
```

## What is built (Phase 0)

| Screen / piece | File |
|---|---|
| Sign-in via OTP (Indian mobile, +91, 6-digit code, 10-min expiry) | `lib/screens/sign_in_screen.dart` |
| Home (welcome card, Restaurants/Hotels placeholders, support footer) | `lib/screens/home_screen.dart` |
| Notifications list (mark read on tap, mark-all-read, beep switch) | `lib/screens/notifications_screen.dart` |
| Bell with red unread badge | `lib/widgets/notification_bell.dart` |
| Empty / skeleton / error states | `lib/widgets/state_views.dart` |
| REST client (JWT, 5 s timeout, 2 retries with backoff) | `lib/services/api_service.dart` |
| Two-tone chime via Web Audio API (880 Hz → 1174 Hz, ~150 ms each) | `lib/services/beep_service.dart` |
| socket.io live notifications + 30 s unread-count poll fallback | `lib/services/notification_socket.dart` |
| Design tokens from the official peacock logo | `lib/design_tokens.dart` |
| PWA manifest + installable shell | `web/manifest.json`, `web/index.html` |

## Design

- Colours (exact, from the logo): navy `#002E50`, navy dark `#001F38`,
  gold `#B08D3E`, gold light `#D4AF6A`, cream `#FAF9F5`, surface
  `#FFFFFF`, text `#1A2B3C`, muted `#6B7A8A`, error `#B42318`,
  success `#1E7B4D`.
- Serif headings (Georgia), system sans body. 16 px margins, 48 px
  buttons, 12 px card radius. Skeleton loaders for lists — never
  spinners. Every screen has empty / loading / error states.
- App icon is a plain navy rounded square with gold "SPG" text (SVG) —
  a placeholder, not the real logo. The official peacock logo is not
  embedded anywhere in this shell.
- No email address is hardcoded anywhere. The home footer points users
  to "support email in app settings (configured by admin)".
- No secrets, keys or phone numbers in code.

## Key decisions

- **Token storage:** `shared_preferences`, not `flutter_secure_storage`.
  This is a web-first PWA and secure storage needs extra web setup; the
  backend issues short-lived JWTs with a rotating refresh token. Revisit
  if a native build ships.
- **Beep:** synthesised with the Web Audio API — no audio asset file.
  Audio unlocks on the first user gesture (sign-in tap). The beep switch
  is persisted (default ON) and the chime never plays when the tab is in
  the background.
- **Socket fallback:** if socket.io drops, the app polls
  `GET /notifications/unread-count` every 30 s until it reconnects.
- **Deep links:** booking / payment / trip / review notifications show a
  "opens in a later phase" placeholder — those detail screens do not
  exist yet.
- **Mark-all-read:** tries `POST /notifications/read-all` first; if the
  backend returns 404 it marks items one by one.

## What is NOT built yet

- Restaurants: search, menus, table booking
- Hotels: search, room booking
- Payments / QR payment record
- Driver / guide booking channels
- Calls via the SPG number
- Profile, bookings history, settings screen
- Push notifications (web push / FCM) — only in-app socket + beep so far
- Any seed data

## Known limits — read this first

- **Compilation is UNVERIFIED.** There is no Flutter SDK on the build VM,
  so `flutter pub get`, `flutter analyze` and `flutter run` have never
  been executed against this code. A careful self-review of imports,
  braces and types was done instead, but the first real compile may
  still surface errors — most likely around `package:web` AudioContext
  interop in `beep_service.dart` and the `socket_io_client` auth option.
- Backend endpoints are assumed from the blueprint/plan
  (`/auth/send-otp`, `/auth/verify-otp`, `/notifications`,
  `/notifications/unread-count`, `/notifications/:id/read`,
  `/notifications/read-all`). If the backend names differ, update
  `api_service.dart` — the paths are all in one file.
- `flutter_bootstrap.js` in `web/index.html` requires Flutter 3.22+.
