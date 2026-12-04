# Changelog

All notable changes to this project are documented here. Only verified work is recorded.

## [Unreleased]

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
