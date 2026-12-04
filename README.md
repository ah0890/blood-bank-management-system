# Blood Bank Management System

Blood bank management system to track donors, blood inventory, and daily blood added and used, plus a donor finder that shows nearby donors of the needed blood type with call and WhatsApp numbers.

> **Status:** under active development, milestone by milestone. See [CHANGELOG.md](CHANGELOG.md) for what is implemented and verified, and [context.md](context.md) for the technical handoff.

## Technology stack
Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · Prisma 7 + SQLite · Zod · Recharts · Lucide · date-fns · Vitest

## Prerequisites
- Node.js ≥ 20.9 (developed on Node 22) and npm

## Getting started
```bash
npm install                 # also generates the Prisma client
cp .env.example .env        # then set AUTH_SECRET (see the comment in the file)
npm run db:migrate          # creates prisma/dev.db and applies migrations
npm run dev                 # http://localhost:3000
```

## Commands
| Command | Purpose |
|---|---|
| `npm run dev` | Development server |
| `npm test` | Unit + integration tests (Vitest, isolated test database) |
| `npm run lint` | ESLint |
| `npm run typecheck` | Route type generation + `tsc --noEmit` |
| `npm run build` / `npm start` | Production build / server |
| `npm run db:migrate` | Create/apply migrations (development) |
| `npm run db:deploy` | Apply migrations (production) |

## Important limitation
This is an administrative and donor-discovery tool. It is **not** a clinical decision system: qualified medical personnel remain responsible for donor screening, testing, crossmatching and transfusion decisions.
