# Changelog

All notable changes to this project are documented here. Only verified work is recorded.

## [Unreleased]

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
