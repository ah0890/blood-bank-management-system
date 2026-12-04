import "server-only";
import { cookies } from "next/headers";
import { db } from "../db";
import { hmac, randomToken } from "../crypto";
import { env } from "../env";
import type { Actor } from "../audit";

export const SESSION_COOKIE = "bb_session";
/** Absolute lifetime of a session. */
export const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
/** Sessions idle for longer than this are rejected. */
export const SESSION_IDLE_MS = 2 * 60 * 60 * 1000;
const TOUCH_INTERVAL_MS = 5 * 60 * 1000;

/** Creates a DB session for the user and returns the raw token (only ever placed in the cookie). */
export async function createSession(userId: string, userAgent: string | null, now = new Date()) {
  const token = randomToken(32);
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);
  await db.session.create({ data: { tokenHash: hmac(token), userId, expiresAt, userAgent, lastUsedAt: now } });
  return { token, expiresAt };
}

export async function setSessionCookie(token: string, expiresAt: Date) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: env().NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
    priority: "high",
  });
}

export async function clearSessionCookie() {
  (await cookies()).delete(SESSION_COOKIE);
}

/** Validates a raw token. Returns the actor or null; expired/idle sessions are deleted. */
export async function validateSessionToken(token: string, now = new Date()): Promise<{ actor: Actor; sessionId: string } | null> {
  if (!token || token.length > 128) return null;
  const session = await db.session.findUnique({
    where: { tokenHash: hmac(token) },
    include: { user: { select: { id: true, email: true, name: true, role: true, isActive: true } } },
  });
  if (!session) return null;
  const idle = now.getTime() - session.lastUsedAt.getTime() > SESSION_IDLE_MS;
  if (session.expiresAt <= now || idle || !session.user.isActive) {
    await db.session.deleteMany({ where: { id: session.id } });
    return null;
  }
  if (now.getTime() - session.lastUsedAt.getTime() > TOUCH_INTERVAL_MS) {
    await db.session.update({ where: { id: session.id }, data: { lastUsedAt: now } });
  }
  const { user } = session;
  return { actor: { id: user.id, email: user.email, name: user.name, role: user.role }, sessionId: session.id };
}

export async function deleteSessionByToken(token: string) {
  await db.session.deleteMany({ where: { tokenHash: hmac(token) } });
}

export async function deleteUserSessions(userId: string) {
  await db.session.deleteMany({ where: { userId } });
}

export async function pruneExpiredSessions(now = new Date()) {
  await db.session.deleteMany({ where: { expiresAt: { lte: now } } });
}
