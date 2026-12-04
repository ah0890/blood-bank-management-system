/**
 * Creates a staff account from environment variables — no credentials are hard-coded.
 *
 *   INITIAL_ADMIN_EMAIL=... INITIAL_ADMIN_PASSWORD=... npm run admin:create
 *   npm run admin:create -- --role STAFF      (create a non-admin staff account)
 *
 * Refuses to overwrite an existing account. Remove INITIAL_ADMIN_PASSWORD from .env afterwards.
 */
import { scriptDb } from "./lib/db";
import { hashPassword, passwordPolicyError } from "../src/server/auth/password";

async function main() {
  const email = (process.env.INITIAL_ADMIN_EMAIL ?? "").trim().toLowerCase();
  const password = process.env.INITIAL_ADMIN_PASSWORD ?? "";
  const name = (process.env.INITIAL_ADMIN_NAME ?? "Administrator").trim() || "Administrator";
  const roleArg = process.argv.indexOf("--role");
  const role = roleArg > -1 ? process.argv[roleArg + 1]?.toUpperCase() : "ADMIN";

  if (role !== "ADMIN" && role !== "STAFF") throw new Error("--role must be ADMIN or STAFF");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Set INITIAL_ADMIN_EMAIL to a valid e-mail address.");
  const policyError = passwordPolicyError(password);
  if (policyError) throw new Error(`INITIAL_ADMIN_PASSWORD: ${policyError}`);

  const db = scriptDb();
  try {
    if (await db.adminUser.findUnique({ where: { email } })) {
      console.log(`An account for ${email} already exists — nothing changed.`);
      return;
    }
    const user = await db.adminUser.create({
      data: { email, name, role, passwordHash: await hashPassword(password) },
    });
    await db.auditLog.create({
      data: {
        action: "user.create",
        entityType: "AdminUser",
        entityId: user.id,
        actorEmail: "cli:admin:create",
        summary: `Created ${role === "ADMIN" ? "administrator" : "staff"} account via CLI`,
      },
    });
    console.log(`Created ${role} account for ${email}. You can now remove INITIAL_ADMIN_PASSWORD from .env.`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
