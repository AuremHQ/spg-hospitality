# Admin panel

Phase 0: the backend serves the static super-admin login page at
`admin/static/login.html` (`/admin/login.html`). It calls
`POST /api/v1/auth/admin/login` (email + password + 2FA code).

`admin/src/App.tsx` is the React starting point for the full admin panels
(restaurant admin + super admin, blueprint §10/§19) — built in Phase 4 with
Vite. It is source only in Phase 0 and is not compiled or served yet.
