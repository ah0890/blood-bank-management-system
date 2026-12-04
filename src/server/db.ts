import "server-only";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "@/generated/prisma/client";
import { env } from "./env";

export type Db = PrismaClient;
export type Tx = Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0];

const globalForDb = globalThis as unknown as { __bbPrisma?: PrismaClient };

function createClient(): PrismaClient {
  // busy timeout lets concurrent writers wait for SQLite's single write lock instead of failing.
  const adapter = new PrismaBetterSqlite3({ url: env().DATABASE_URL, timeout: 5000 });
  return new PrismaClient({ adapter, log: env().NODE_ENV === "development" ? ["warn", "error"] : ["error"] });
}

export const db: PrismaClient = globalForDb.__bbPrisma ?? createClient();
if (env().NODE_ENV !== "production") globalForDb.__bbPrisma = db;

/** Options for transactions that move inventory: wait for SQLite's write lock instead of failing fast. */
export const WRITE_TX_OPTIONS = { maxWait: 10_000, timeout: 20_000 } as const;

/**
 * Takes SQLite's write lock at the very start of an interactive transaction (the equivalent of
 * BEGIN IMMEDIATE). Without it, two processes can both read and then deadlock when upgrading to a
 * write lock; with it, competing transactions queue on the busy timeout and run one at a time.
 * (On PostgreSQL the compare-and-set updates + unique constraints already guarantee correctness.)
 */
export async function acquireWriteLock(tx: Tx): Promise<void> {
  await tx.$executeRaw`UPDATE "BloodBankSettings" SET "id" = "id" WHERE "id" = 1`;
}
