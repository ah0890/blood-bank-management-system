import "server-only";
import { z } from "zod";
import { db } from "../db";
import { writeAudit } from "../audit";
import { AppError } from "../errors";
import { consumeRateLimit, RATE_LIMITS, resetRateLimit } from "../rate-limit";
import { getDummyHash, verifyPassword } from "../auth/password";

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid e-mail address.").max(254),
  password: z.string().min(1, "Enter your password.").max(256),
});

const GENERIC_FAILURE = "Invalid e-mail or password.";

/**
 * Verifies credentials with per-IP and per-account rate limiting. Always returns the same
 * generic error for unknown accounts, wrong passwords and inactive accounts, and spends the
 * same Argon2 work in every case to avoid user enumeration through timing.
 */
export async function authenticate(input: { email: string; password: string }, clientId: string) {
  const { email, password } = input;

  const ipLimit = await consumeRateLimit(RATE_LIMITS.loginPerIp, clientId);
  const acctLimit = await consumeRateLimit(RATE_LIMITS.loginPerAccount, `acct:${email}`);
  if (!ipLimit.allowed || !acctLimit.allowed) {
    const wait = Math.max(ipLimit.retryAfterSeconds, acctLimit.retryAfterSeconds);
    throw new AppError("RATE_LIMITED", `Too many sign-in attempts. Please wait ${Math.ceil(wait / 60)} minute(s) and try again.`);
  }

  const user = await db.adminUser.findUnique({ where: { email } });
  const ok = user ? await verifyPassword(user.passwordHash, password) : await verifyPassword(await getDummyHash(), password).then(() => false);

  if (!user || !ok || !user.isActive) {
    await writeAudit(db, null, {
      action: "auth.login_failed",
      entityType: "AdminUser",
      entityId: user?.id ?? null,
      summary: "Failed sign-in attempt",
    });
    throw new AppError("UNAUTHENTICATED", GENERIC_FAILURE);
  }

  await resetRateLimit(RATE_LIMITS.loginPerAccount, `acct:${email}`);
  await db.adminUser.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  const actor = { id: user.id, email: user.email, name: user.name, role: user.role };
  await writeAudit(db, actor, { action: "auth.login", entityType: "AdminUser", entityId: user.id, summary: "Signed in" });
  return actor;
}
