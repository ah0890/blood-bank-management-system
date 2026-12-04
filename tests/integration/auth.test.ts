import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { authenticate } from "@/server/services/auth";
import { createSession, deleteSessionByToken, SESSION_IDLE_MS, SESSION_TTL_MS, validateSessionToken } from "@/server/auth/session";
import { hashPassword, passwordPolicyError, verifyPassword } from "@/server/auth/password";
import { AppError } from "@/server/errors";
import { createUser, resetDb, TEST_PASSWORD } from "./helpers";

beforeEach(resetDb);

describe("password hashing", () => {
  it("stores Argon2id hashes, never plaintext", async () => {
    const h = await hashPassword("some-password-123");
    expect(h.startsWith("$argon2id$")).toBe(true);
    expect(h).not.toContain("some-password-123");
    expect(await verifyPassword(h, "some-password-123")).toBe(true);
    expect(await verifyPassword(h, "wrong")).toBe(false);
  });
  it("enforces a password policy", () => {
    expect(passwordPolicyError("short1")).toMatch(/at least/);
    expect(passwordPolicyError("onlyletterslong")).toMatch(/letters and numbers/);
    expect(passwordPolicyError("letters-and-123")).toBeNull();
  });
});

describe("authenticate", () => {
  it("accepts valid credentials and audits the sign-in", async () => {
    const user = await createUser("ADMIN");
    const actor = await authenticate({ email: user.email, password: TEST_PASSWORD }, "ip-1");
    expect(actor.id).toBe(user.id);
    expect(await db.auditLog.count({ where: { action: "auth.login", actorId: user.id } })).toBe(1);
  });

  it("rejects a wrong password and an unknown account with the same generic message", async () => {
    const user = await createUser("ADMIN");
    const wrong = await authenticate({ email: user.email, password: "nope-nope-123" }, "ip-2").catch((e) => e);
    const unknown = await authenticate({ email: "ghost@example.test", password: "nope-nope-123" }, "ip-2").catch((e) => e);
    expect(wrong).toBeInstanceOf(AppError);
    expect(unknown).toBeInstanceOf(AppError);
    expect(wrong.message).toBe(unknown.message);
    expect(wrong.message).toBe("Invalid e-mail or password.");
  });

  it("rejects deactivated accounts", async () => {
    const user = await createUser("STAFF");
    await db.adminUser.update({ where: { id: user.id }, data: { isActive: false } });
    await expect(authenticate({ email: user.email, password: TEST_PASSWORD }, "ip-3")).rejects.toThrow("Invalid e-mail or password.");
  });

  it("rate-limits repeated failures per account", async () => {
    const user = await createUser("ADMIN");
    for (let i = 0; i < 5; i++) {
      await authenticate({ email: user.email, password: "bad-password-1" }, `ip-r${i}`).catch(() => undefined);
    }
    const e = await authenticate({ email: user.email, password: TEST_PASSWORD }, "ip-fresh").catch((x) => x);
    expect(e).toBeInstanceOf(AppError);
    expect((e as AppError).code).toBe("RATE_LIMITED");
  });

  it("rate-limits per client IP across accounts", async () => {
    for (let i = 0; i < 10; i++) {
      await authenticate({ email: `u${i}@example.test`, password: "bad-password-1" }, "ip-flood").catch(() => undefined);
    }
    const e = await authenticate({ email: "another@example.test", password: "x-123456789" }, "ip-flood").catch((x) => x);
    expect((e as AppError).code).toBe("RATE_LIMITED");
  });
});

describe("sessions", () => {
  it("stores only a hash of the token and validates it", async () => {
    const user = await createUser("ADMIN");
    const { token } = await createSession(user.id, "vitest");
    const row = await db.session.findFirstOrThrow({ where: { userId: user.id } });
    expect(row.tokenHash).not.toBe(token);
    const v = await validateSessionToken(token);
    expect(v?.actor.email).toBe(user.email);
    expect(await validateSessionToken("forged-token")).toBeNull();
  });

  it("expires after the absolute lifetime", async () => {
    const user = await createUser("ADMIN");
    const t0 = new Date("2026-01-01T00:00:00Z");
    const { token } = await createSession(user.id, null, t0);
    // keep it active (not idle) but past the absolute TTL
    await db.session.updateMany({ data: { lastUsedAt: new Date(t0.getTime() + SESSION_TTL_MS) } });
    expect(await validateSessionToken(token, new Date(t0.getTime() + SESSION_TTL_MS + 1000))).toBeNull();
    expect(await db.session.count()).toBe(0);
  });

  it("expires after the idle timeout", async () => {
    const user = await createUser("ADMIN");
    const t0 = new Date("2026-01-01T00:00:00Z");
    const { token } = await createSession(user.id, null, t0);
    expect(await validateSessionToken(token, new Date(t0.getTime() + SESSION_IDLE_MS + 1000))).toBeNull();
  });

  it("logout deletes the session", async () => {
    const user = await createUser("ADMIN");
    const { token } = await createSession(user.id, null);
    await deleteSessionByToken(token);
    expect(await validateSessionToken(token)).toBeNull();
  });

  it("deactivating a user invalidates their sessions", async () => {
    const user = await createUser("STAFF");
    const { token } = await createSession(user.id, null);
    await db.adminUser.update({ where: { id: user.id }, data: { isActive: false } });
    expect(await validateSessionToken(token)).toBeNull();
  });
});
