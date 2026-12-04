import { db } from "@/server/db";
import { hashPassword } from "@/server/auth/password";
import type { Actor } from "@/server/audit";

/** Wipes all tables in FK-safe order (test database only). */
export async function resetDb() {
  if (!process.env.DATABASE_URL?.includes("tests/.tmp")) throw new Error("Refusing to reset a non-test database");
  await db.issuanceAllocation.deleteMany();
  await db.inventoryEvent.deleteMany();
  await db.bloodIssuance.deleteMany();
  await db.inventoryUnit.deleteMany();
  await db.donation.deleteMany();
  await db.donor.deleteMany();
  await db.auditLog.deleteMany();
  await db.session.deleteMany();
  await db.adminUser.deleteMany();
  await db.rateLimitBucket.deleteMany();
  await db.lowStockThreshold.deleteMany();
  await db.componentPolicy.deleteMany();
  await db.bloodBankSettings.deleteMany();
}

export const TEST_PASSWORD = "correct-horse-42-battery";

export async function createUser(role: "ADMIN" | "STAFF" = "ADMIN", email = `${role.toLowerCase()}@example.test`): Promise<Actor> {
  const u = await db.adminUser.create({
    data: { email, name: `${role} User`, role, passwordHash: await hashPassword(TEST_PASSWORD) },
  });
  return { id: u.id, email: u.email, name: u.name, role: u.role };
}
