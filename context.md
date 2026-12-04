# context.md — Project handoff

> Read this first in every new session, then check `git status`, `git log -5`, and continue from **Pending tasks**.
> Trust the repository over this file if they disagree (and fix this file).

## Objective
Production-quality Blood Bank Management System: staff manage donors, donations, inventory (per bag), issuance (FEFO), daily reports, dashboard, settings, audit; the public finds consenting, available, eligible donors by blood group + location and contacts them via call/WhatsApp.

## Target users
- **Staff / Admin** (authenticated; roles `ADMIN`, `STAFF`). Settings, reversals, donation voiding and blood-group corrections are ADMIN-only.
- **Public / patient attendants** (unauthenticated) — `/find-donors`, mobile-first.

## Architecture
- Next.js 16.5 App Router (Turbopack), React 19, TypeScript strict, Tailwind CSS 4 (tokens in `src/app/globals.css`).
- `cacheComponents: false` — classic dynamic rendering; sensitive data is never cached across requests.
- Prisma 7.10 (`prisma-client` generator → `src/generated/prisma`, git-ignored) + SQLite via `@prisma/adapter-better-sqlite3`. `prisma.config.ts` holds the datasource URL & seed command.
- Layers: `src/lib/domain` (pure, client-safe rules: compatibility, eligibility, dates/timezone, geo, phone, inventory rules, CSV) → `src/server/services` (DB + business logic, take an `Actor`) → server actions / route handlers (auth via `src/server/auth/dal.ts`, Zod validation) → UI.

## Database overview (prisma/schema.prisma)
AdminUser, Session (HMAC'd token), Donor (consent + timestamps, soft-archive), Donation (idempotent `submissionKey`), InventoryUnit (bag; status), InventoryEvent (append-only stock ledger with `effectiveAt` and ±1 delta → historical opening/closing stock), BloodIssuance (+ reversal fields), IssuanceAllocation (`activeUnitId` nullable UNIQUE ⇒ a bag can't be in two active issuances), BloodBankSettings (single row), LowStockThreshold, ComponentPolicy (shelf life), AuditLog (append-only), RateLimitBucket.
Totals (stock, donor donation counts) are always derived from records. `Donor.lastDonationAt` is a transactionally maintained projection of COMPLETED donations.

## Important folders
- `src/app/(public)` public site · `src/app/admin` staff console · `src/app/api` route handlers
- `src/server` env, db, auth, audit, rate-limit, services, validation
- `src/components/ui` design-system primitives · `src/components/admin|public` feature components
- `prisma/` schema, migrations, seed · `scripts/` admin creation, dev reset · `tests/unit|integration|e2e`

## Status
- Current milestone: **M8 — Dashboard, settings & polish** (next)
- Completed: M1 Foundation, M2 Auth & security, M3 Donors, M4 Donations & inventory, M5 Issuance + seed, M6 Daily reports, M7 Public donor finder (see CHANGELOG)

## Technical decisions
- FEFO allocation; expiry DATE = usable through end of that business day (`expiresAt` = next day 00:00 in app TZ).
- Business dates use the configured timezone (default Asia/Karachi). Past-dated transactions are stamped 12:00 local.
- Phone numbers stored as E.164; country codes are never guessed.
- Public compatibility = ABO/Rh red-cell only; exact group first, then same-ABO, other, O; recipient's Rh first.
- Ledger deltas: in-stock→out-of-stock = −1; EXPIRED→DISCARDED (disposal) = 0, so stock arithmetic always reconciles.
- Expiry sweep runs lazily before inventory reads/issuance/reports (no cron needed); events use effectiveAt = expiresAt.
- Inventory-moving transactions call `acquireWriteLock` first (SQLite BEGIN IMMEDIATE equivalent) and use WRITE_TX_OPTIONS timeouts.
- Seed replays history through services with a simulated clock (`now` parameter) — keep services' `now` params when refactoring.
- Scripts reuse services via `scripts/lib/server-only-stub.ts` (stubs `server-only` in the require cache).
- Reports are computed from the ledger (opening/closing = Σ stockDelta before day start/end), never from current unit status, so past days stay accurate. Net change = added − issued (as specified); returns/expiries/discards are shown separately and reconcile to closing.
- Report exports: `GET /api/admin/reports/daily?format=csv|pdf&date=&component=` (401 unauthenticated, 400 invalid/future date, audited, `no-store`). PDF via pdfkit (server external package, built-in Helvetica). Aggregates only — no donor/patient data.
- Charts: Recharts client components in `src/components/charts`; palette added #257de0 / issued #f47230 (validated; orange < 3:1 so every chart has a legend and a data-table view).
- Public finder (`/find-donors`): server action → `publicDonorSearch` (rate limit first: 20/10 min + 5/30 s per client, then Zod) → `findPublicDonors`. SQL filters: consent, available, not archived, compatible red-cell group, eligibility bounds (re-checked in code), and city OR within `publicSearchRadiusKm` bounding box. Ranking: exact → compatible; then within-radius by distance → same area → same city; then compatibility preference, name. Result cap = `publicResultLimit`.
- Public DTO (`PublicDonor`) is the only donor shape sent to visitors: display name, group, match type, city, area, rounded distance (null if unknown — never invented), phone, tel:/wa.me links. No IDs, address, coordinates, DOB, e-mail, notes or history. WhatsApp link only if a WhatsApp number was shared.
- Visitor geolocation: requested only on button click, rounded to 3 decimals client-side, sent via POST (not in URLs), never stored or logged.
- Phone display grouping uses a small table of known country codes; unknown codes are not guessed.
- Rate limiting is DB-backed fixed-window (works across restarts / single host only).

## Tests actually executed
- M1: `npm test` → 41 unit tests passed (compatibility, eligibility boundary, dates/TZ, geo, phone/WhatsApp, FEFO, CSV). `npm run typecheck`, `npm run lint`, `npm run build` passed; `next start` served `/`, `/api/health` → `{"status":"ok","database":"ok"}` with security headers.
- M2: `npm test` → 53 passed (41 unit + 12 auth integration). `npx playwright test` (after `npm run build`) → 5 auth E2E passed (redirects, forged cookie, invalid login, login/logout + httpOnly cookie, CSP nonce).
- M3: `npm test` → 66 passed (adds 13 donor integration tests). E2E: 6 passed (adds donor register → validation-preserving → consent withdrawal flow).
- M4: `npm test` → 78 passed (adds 12 donation/inventory integration tests). E2E: 7 passed (adds donation → inventory flow).
- M5: `npm test` → 88 passed (adds 9 issuance + 1 multi-process concurrency test). `npm run db:reset-dev -- --yes && npm run db:seed` → 120 donors, 142 donations, 76 issuances, all statuses present. E2E (seeded DB): 8 passed.
- M6: `npm test` → 95 passed (adds 7 report tests: per-day opening/added/issued/net/closing, historical accuracy after later activity, returns/discards reconciliation vs live stock, component filter, future/malformed dates, trends, CSV content without personal data, PDF generation). E2E: 10 passed (adds unauthenticated export 401, report page + date filter + CSV/PDF export). Typecheck, lint, build passed; report page screenshot reviewed.
- M7: `npm test` → 106 passed (adds 11 public-search tests: exact-first/compatible ranking, exclusion of non-consenting/unavailable/archived/recent/under-age donors, immediate consent withdrawal, distance → area → city ranking without invented distances, exact outranks closer compatible, DTO contains no private fields, WhatsApp link format/omission, result limit, validation, burst + sustained rate limits, city suggestions; plus phone display cases). E2E: 18 passed (adds 4 finder tests × desktop + mobile: manual search with tel/wa.me links and no geolocation on load, denied geolocation still searchable, shared location shows distances, server-side rate limit). Mobile screenshot reviewed.

## Pending tasks
M8 dashboard/settings polish → M9 QA/security/docs.

## Known bugs
- None known.
- `npm audit`: 3 high findings in `effect` (dev-only dependency of the Prisma CLI, not shipped to runtime). Re-check on Prisma updates.

## Security considerations
Argon2id hashing, DB sessions (HMAC'd tokens, httpOnly/SameSite=Lax/Secure in prod, 8h absolute + 2h idle), server-side authorization in every action/handler, Zod on all input, security headers, append-only audit, public DTO separated from admin data, rate limits on login and public search.

## Environment variables (names only)
`DATABASE_URL`, `AUTH_SECRET`, `INITIAL_ADMIN_EMAIL`, `INITIAL_ADMIN_PASSWORD`, `INITIAL_ADMIN_NAME`, `APP_TIMEZONE`, `TRUST_PROXY`, `NODE_ENV`.

## Commands
`npm install` · `npm run db:migrate` · `npm run db:seed` · `npm run db:reset-dev -- --yes` · `npm run admin:create` · `npm run dev` · `npm test` · `npm run build && npm run test:e2e` (E2E uses tests/.tmp/e2e.db) · · `npm run lint` · `npm run typecheck` · `npm run build` · `npm start`

## Deployment considerations
SQLite = single host, persistent disk, regular file backups (`sqlite3 .backup`). Multi-instance → migrate to PostgreSQL (change provider + adapter). Set `TRUST_PROXY=true` only behind a proxy that overwrites X-Forwarded-For. HTTPS required in production (Secure cookies).

## Git
Branch `main`, remote `origin` (user-managed). Identity confirmed by user; pushing each verified milestone is authorized.
Latest verified commit: _(updated after each milestone commit)_
