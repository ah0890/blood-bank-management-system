import "server-only";
import { db } from "./db";
import { hmac } from "./crypto";

export type RateLimitRule = { name: string; limit: number; windowMs: number };

export const RATE_LIMITS = {
  publicSearch: { name: "search", limit: 20, windowMs: 10 * 60 * 1000 },
  publicSearchBurst: { name: "search-burst", limit: 5, windowMs: 30 * 1000 },
  loginPerIp: { name: "login-ip", limit: 10, windowMs: 15 * 60 * 1000 },
  loginPerAccount: { name: "login-acct", limit: 5, windowMs: 15 * 60 * 1000 },
} satisfies Record<string, RateLimitRule>;

export type RateLimitResult = { allowed: boolean; remaining: number; retryAfterSeconds: number };

/**
 * Fixed-window counter stored in the database (RateLimitBucket). Identifiers are HMAC'd so
 * raw IPs / e-mails are never stored. Works across restarts and across processes that share
 * the same SQLite file; it is NOT a distributed limiter for multi-host deployments — use a
 * shared store (PostgreSQL/Redis) or an edge WAF there (see README → Known limitations).
 */
export async function consumeRateLimit(rule: RateLimitRule, identifier: string, now = new Date()): Promise<RateLimitResult> {
  const key = `${rule.name}:${hmac(identifier).slice(0, 32)}`;
  return db.$transaction(async (tx) => {
    const bucket = await tx.rateLimitBucket.findUnique({ where: { key } });
    const windowExpired = !bucket || now.getTime() - bucket.windowStart.getTime() >= rule.windowMs;
    if (windowExpired) {
      await tx.rateLimitBucket.upsert({
        where: { key },
        create: { key, windowStart: now, count: 1 },
        update: { windowStart: now, count: 1 },
      });
      return { allowed: true, remaining: rule.limit - 1, retryAfterSeconds: 0 };
    }
    const retryAfterSeconds = Math.ceil((bucket.windowStart.getTime() + rule.windowMs - now.getTime()) / 1000);
    if (bucket.count >= rule.limit) return { allowed: false, remaining: 0, retryAfterSeconds };
    const updated = await tx.rateLimitBucket.update({ where: { key }, data: { count: { increment: 1 } } });
    return { allowed: true, remaining: Math.max(0, rule.limit - updated.count), retryAfterSeconds: 0 };
  });
}

export async function resetRateLimit(rule: RateLimitRule, identifier: string): Promise<void> {
  const key = `${rule.name}:${hmac(identifier).slice(0, 32)}`;
  await db.rateLimitBucket.deleteMany({ where: { key } });
}

/** Housekeeping: removes buckets idle for more than a day. */
export async function pruneRateLimits(now = new Date()): Promise<number> {
  const r = await db.rateLimitBucket.deleteMany({ where: { updatedAt: { lt: new Date(now.getTime() - 86_400_000) } } });
  return r.count;
}
