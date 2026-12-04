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
