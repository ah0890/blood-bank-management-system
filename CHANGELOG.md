# Changelog

All notable changes to this project are documented here. Only verified work is recorded.

## [Unreleased]

### M7 — Public donor finder (2026-12-04)
#### Added
- Mobile-first `/find-donors`: large blood-group buttons (pre-selectable from the home page), city (suggestions from
  listable donors only), optional area, optional "Use my current location" (asked only on click, with explanation and
  graceful handling of denied/unavailable/timeout), clear compatibility disclaimer.
- Matching: only donors who consented, are available, not archived and currently eligible (interval + age);
  ABO/Rh red-cell compatibility with exact matches first, then compatible groups; ranking by distance (Haversine,
  within the configured radius), then same area, then same city. Distances are rounded and never invented — the page
  says when they could not be calculated.
- Result cards: display name, group, exact/compatible label, area and city, distance, availability and eligibility,
  phone, Call (`tel:`) and WhatsApp (`wa.me` with the pre-filled, encoded message; opens in a new tab) buttons.
- Privacy: a dedicated public DTO excludes IDs, address, coordinates, DOB, e-mail, notes and history; consent
  withdrawal takes effect on the next search; configurable result limit.
- Abuse protection: server-side, per-client rate limits (20 per 10 minutes plus 5 per 30 seconds), validated input,
  safe error messages.

#### Fixed
- Phone display grouping no longer guesses country-code length (e.g. +1 numbers showed as "+12 02 …").

#### Tests
- 11 public-search integration tests, extra phone unit cases, and 4 finder E2E tests run on desktop and mobile.

### M6 — Daily reports and analytics (2026-12-04)
#### Added
- `/admin/reports`: report date (defaults to today, future dates rejected) and component filter; summary cards and
  tables by blood group and by component — opening stock, added, issued, net change (added − issued), returned,
  expired, discarded, closing stock — computed from the append-only inventory ledger so historical days stay accurate.
- Charts: units added vs issued for the last 7 and 30 days, and blood-group activity (30 days); each with legend,
  tooltip, empty state and an accessible data-table view.
- CSV export (UTF-8 BOM, formula-injection safe) and one-page PDF export (title, date, generation time, summary,
  tables, 7-day bar chart) via `/api/admin/reports/daily`; authenticated staff only, `no-store`, audited.
  Exports contain aggregate figures only.

#### Tests
- 7 report integration tests and 2 E2E tests (see context.md).

### M5 — Blood issuance (2026-12-04)
#### Added
- Issuance form (patient, hospital, exact blood group + component, units, issue date, purpose, optional reference,
  notes) with live issuable-stock hint; the issuing staff member is recorded from the session.
- FEFO allocation in one transaction: expiry sweep → AVAILABLE units of the exact group/component, collected by the
  issue time and unexpired, ordered by earliest expiry → all-or-nothing allocation (insufficient stock issues nothing).
- Double-allocation protection: compare-and-set unit claims, UNIQUE active allocation per bag, idempotency key, and an
  early SQLite write lock (BEGIN IMMEDIATE equivalent) so concurrent processes queue instead of deadlocking.
- Admin-only audited reversal: issuance and allocations preserved (allocations released), units returned to stock
  only if still in date, otherwise discarded; ledger stays reconciled.
- Issuance history with search/filters/pagination and detail page with allocated bags.
- Lock-contention errors are mapped to a friendly "please retry" message.
- Synthetic seed (`npm run db:seed`): 120 fictional donors (reserved fictional phone range), all 8 groups, varied
  eligibility/availability/consent; ~120 days of donations, issuances, discards, reservations and expiries replayed
  through the real services with a simulated clock, so all records reconcile. Refuses to run on a non-empty database.
- `npm run db:reset-dev -- --yes` — development-only reset (local file databases only, never in production).

#### Tests
- 9 issuance integration tests (FEFO order, insufficient stock, expired/reserved/other-component exclusion,
  duplicate submissions, 8 concurrent requests, DB-level unique active allocation, validation, reversal with
  return/discard and re-issue) + a multi-process test (5 OS processes against one SQLite file — no bag issued twice).
- E2E issuance flow (over-request rejected with input preserved; FEFO issue; history search).

### M4 — Donations and inventory (2026-12-04)
#### Added
- Donation workflow: donor search/selection, blood-group confirmation (must match registration), donation date,
  1–4 units with per-unit component, expiry (defaulted from shelf-life policy) and volume, notes.
- Atomic processing in one transaction: donation + unique reference, bag records (unique bag IDs) linked to donor
  and donation, COLLECTED ledger events, donor last-donation projection, audit.
- Duplicate protection: client idempotency key (unique `submissionKey`), disabled submit while pending; concurrent
  duplicate submissions resolve to the original donation.
- Validation: no future or impossible dates, max 365-day backdating, expiry after collection and within the
  configured component shelf life, no already-expired units; eligibility rule enforced unless an audited override is given.
- Admin-only donation voiding (only if no unit was issued): in-stock units discarded through the ledger, donor
  last-donation recomputed.
- Inventory: eight blood-group stock cards (available/reserved/threshold/low-stock/near-expiry, component breakdown),
  near-expiry list, expired-awaiting-disposal view, filterable/paginated unit list, unit detail with ledger.
- Automatic expiry sweep (idempotent, ledger event effective at the expiry instant); expired units are excluded from
  stock; reserve / release / discard (reason required) with compare-and-set updates and audit.

#### Tests
- 12 donation/inventory integration tests (atomicity, idempotency incl. concurrent duplicates, group mismatch,
  date/shelf-life validation, rollback, interval override, voiding, derived stock & low stock, expiry sweep,
  near-expiry, disposal ledger arithmetic) and 1 E2E donation → inventory flow.

### M3 — Donor management (2026-12-04)
#### Added
- Donor registry: register, edit, profile, server-side search (name/phone/city/area), filters (group, city,
  eligibility, availability, consent, archived), sorting and pagination.
- Dynamic eligibility (configurable interval + age range, business-day boundaries) shown with reasons and
  next-eligible date; availability kept separate from eligibility.
- Explicit public-contact consent: unchecked by default, exact consent statement, timestamps for grant and
  withdrawal, confirmation dialogs, immediate withdrawal; restore never re-grants consent.
- Safeguarded removal: archive (soft delete, withdraws consent/availability, preserves history); permanent
  delete only for admins and only when no donation records exist.
- Audited blood-group correction workflow (admin + reason); audit entries record changed field names only.
- Donation history on the donor profile (reference, group, units, linked bags with status, donation status).
- Shared Zod validation (E.164 phones without guessed country codes, strict dates, coordinate pairs).

#### Tests
- 13 donor integration tests (validation, consent default/timestamps/withdrawal, availability, correction
  workflow, delete/archive safeguards, 89/90-day eligibility filter boundary) and 1 donor E2E flow.

### M2 — Authentication and security foundation (2026-12-04)
#### Added
- Staff authentication: e-mail + password, Argon2id hashing (OWASP parameters), generic error messages,
  constant-work verification for unknown accounts.
- Database-backed sessions: random 256-bit token in an httpOnly, SameSite=Lax (Secure in production) cookie;
  only an HMAC of the token is stored; 8-hour absolute and 2-hour idle expiry; logout deletes the session;
  deactivated users lose access immediately.
- Data Access Layer (`requireActor`, `requireAdmin`, redirect variants) used by every protected page, action and handler.
- `proxy.ts`: per-request nonce-based Content-Security-Policy and optimistic `/admin` redirect.
- DB-backed fixed-window rate limiting (HMAC'd identifiers) for login per IP and per account.
- Append-only audit log helper and Audit Log page (filter + server-side pagination).
- Settings service with defaults (interval, near-expiry, timezone, limits, thresholds, shelf-life policies).
- `npm run admin:create` — creates the first administrator (or `--role STAFF`) from environment variables; refuses duplicates.
- Playwright E2E harness with a disposable database (`tests/e2e/prepare.ts`).

#### Tests
- 12 auth integration tests (hashing, valid/invalid login, inactive users, per-account and per-IP rate limits,
  session hashing, absolute and idle expiry, logout) and 5 E2E auth tests — all passing.

### M1 — Foundation and architecture (2026-12-04)
#### Added
- Next.js 16.5 App Router application (TypeScript strict, Tailwind CSS 4, ESLint flat config).
- Prisma 7 + SQLite (better-sqlite3 driver adapter) with the complete initial schema and migration `init`:
  users, sessions, donors, donations, inventory units, inventory event ledger, issuances, allocations,
  settings, low-stock thresholds, component policies, audit log, rate-limit buckets.
- Validated server environment (`src/server/env.ts`) and `.env.example`.
- Pure domain modules: blood groups/components, red-cell compatibility, eligibility, timezone-aware
  business dates, Haversine distance, E.164 phone + WhatsApp links, FEFO/expiry/stock rules, CSV escaping.
- Design tokens (burgundy brand, neutral surfaces, semantic colours, radii, shadows) and UI primitives
  (buttons, cards, badges, alerts, tables, form fields, accessible confirm dialog, submit button).
- Public layout with Home, About and Help pages; admin shell (desktop sidebar + mobile drawer).
- `/api/health` liveness + database check; security headers (nosniff, frame DENY, referrer, permissions, HSTS in prod).
- Vitest setup with an isolated, freshly migrated test database; 41 domain unit tests.
- Documentation: README.md, context.md, CHANGELOG.md.
