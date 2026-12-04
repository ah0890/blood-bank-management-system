import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { AppError } from "@/server/errors";
import { recordDonation, voidDonation } from "@/server/services/donations";
import { changeUnitStatus, expireDueUnits, nearExpiryUnits, stockSummary } from "@/server/services/inventory";
import { getSettings } from "@/server/services/settings";
import { shiftBusinessDate } from "@/lib/domain/dates";
import { createUser, resetDb } from "./helpers";
import { donate, makeDonor, today } from "./factories";

beforeEach(resetDb);

describe("recording donations", () => {
  it("creates the donation, linked bags, ledger events and updates the donor atomically", async () => {
    const staff = await createUser("STAFF");
    const donor = await makeDonor(staff);
    const res = await donate(staff, donor, { units: [{ component: "RBC", expiresInDays: 40 }, { component: "PLASMA", expiresInDays: 300 }] });
    expect(res.duplicate).toBe(false);
    expect(res.reference).toMatch(/^DON-\d{8}-[0-9A-Z]{6}$/);

    const units = await db.inventoryUnit.findMany({ where: { donationId: res.donationId } });
    expect(units).toHaveLength(2);
    expect(new Set(units.map((u) => u.bagId)).size).toBe(2);
    for (const u of units) {
      expect(u.donorId).toBe(donor.id);
      expect(u.status).toBe("AVAILABLE");
      expect(u.bloodGroup).toBe("A_POS");
    }
    expect(await db.inventoryEvent.count({ where: { type: "COLLECTED", stockDelta: 1 } })).toBe(2);
    const d = await db.donor.findUniqueOrThrow({ where: { id: donor.id } });
    expect(d.lastDonationAt).not.toBeNull();
    expect(await db.auditLog.count({ where: { action: "donation.record" } })).toBe(1);
  });

  it("is idempotent on the submission key (duplicate submissions create nothing)", async () => {
    const staff = await createUser("STAFF");
    const donor = await makeDonor(staff);
    const key = randomUUID();
    const a = await donate(staff, donor, { key });
    const b = await donate(staff, donor, { key });
    expect(b.duplicate).toBe(true);
    expect(b.donationId).toBe(a.donationId);
    expect(await db.donation.count()).toBe(1);
    expect(await db.inventoryUnit.count()).toBe(1);
  });

  it("handles concurrent duplicate submissions without creating two donations", async () => {
    const staff = await createUser("STAFF");
    const donor = await makeDonor(staff);
    const key = randomUUID();
    const results = await Promise.all([donate(staff, donor, { key }), donate(staff, donor, { key }), donate(staff, donor, { key })]);
    expect(new Set(results.map((r) => r.donationId)).size).toBe(1);
    expect(await db.donation.count()).toBe(1);
    expect(await db.inventoryUnit.count()).toBe(1);
  });

  it("rejects a blood group that differs from the donor's registered group", async () => {
    const staff = await createUser("STAFF");
    const donor = await makeDonor(staff);
    const e = await recordDonation(staff, {
      submissionKey: randomUUID(),
      donorId: donor.id,
      bloodGroup: "B_POS",
      donationDate: await today(),
      units: [{ component: "WHOLE_BLOOD", expiryDate: shiftBusinessDate(await today(), 10) }],
    }).catch((x) => x);
    expect(e).toBeInstanceOf(AppError);
    expect(e.fieldErrors.bloodGroup).toBeDefined();
    expect(await db.donation.count()).toBe(0);
    expect(await db.inventoryUnit.count()).toBe(0);
  });

  it("rejects invalid dates and expiries beyond the component shelf life", async () => {
    const staff = await createUser("STAFF");
    const donor = await makeDonor(staff);
    const t = await today();
    const base = { submissionKey: randomUUID(), donorId: donor.id, bloodGroup: "A_POS" };
    const future = await recordDonation(staff, { ...base, donationDate: shiftBusinessDate(t, 1), units: [{ component: "PLASMA", expiryDate: shiftBusinessDate(t, 30) }] }).catch((x) => x);
    expect(future.fieldErrors.donationDate).toBeDefined();
    const platelets = await recordDonation(staff, { ...base, donationDate: t, units: [{ component: "PLATELETS", expiryDate: shiftBusinessDate(t, 6) }] }).catch((x) => x);
    expect(platelets.fieldErrors["units.0.expiryDate"][0]).toMatch(/shelf life/);
    const impossible = await recordDonation(staff, { ...base, donationDate: "2026-02-30", units: [{ component: "PLASMA", expiryDate: shiftBusinessDate(t, 6) }] }).catch((x) => x);
    expect(impossible.fieldErrors.donationDate).toBeDefined();
    expect(await db.inventoryUnit.count()).toBe(0);
  });

  it("does not create inventory without a valid donor (transaction rolls back)", async () => {
    const staff = await createUser("STAFF");
    const t = await today();
    await expect(
      recordDonation(staff, { submissionKey: randomUUID(), donorId: "missing", bloodGroup: "A_POS", donationDate: t, units: [{ component: "PLASMA", expiryDate: shiftBusinessDate(t, 20) }] }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await db.inventoryUnit.count()).toBe(0);
    expect(await db.inventoryEvent.count()).toBe(0);
  });

  it("enforces the donation interval unless an audited override is given", async () => {
    const staff = await createUser("STAFF");
    const donor = await makeDonor(staff);
    await donate(staff, donor, { daysAgo: 30 });
    const e = await donate(staff, donor).catch((x) => x);
    expect(e.fieldErrors.overrideEligibility).toBeDefined();
    await donate(staff, donor, { override: true });
    expect(await db.auditLog.count({ where: { action: "donation.eligibility_override" } })).toBe(1);
  });

  it("voiding (admin only) discards in-stock units and recomputes the donor's last donation", async () => {
    const admin = await createUser("ADMIN");
    const staff = await createUser("STAFF");
    const donor = await makeDonor(admin);
    const first = await donate(admin, donor, { daysAgo: 120 });
    const second = await donate(admin, donor);
    await expect(voidDonation(staff, second.donationId, "Recorded in error")).rejects.toMatchObject({ code: "FORBIDDEN" });
    await voidDonation(admin, second.donationId, "Recorded in error");
    const unit = await db.inventoryUnit.findFirstOrThrow({ where: { donationId: second.donationId } });
    expect(unit.status).toBe("DISCARDED");
    const firstDonation = await db.donation.findUniqueOrThrow({ where: { id: first.donationId } });
    const d = await db.donor.findUniqueOrThrow({ where: { id: donor.id } });
    expect(d.lastDonationAt?.getTime()).toBe(firstDonation.donatedAt.getTime());
  });
});

describe("inventory", () => {
  it("derives stock counts from unit records and flags low stock", async () => {
    const staff = await createUser("STAFF");
    const a = await makeDonor(staff);
    const o = await makeDonor(staff, { bloodGroup: "O_NEG" });
    await donate(staff, a, { units: [{}, { component: "RBC", expiresInDays: 30 }] });
    await donate(staff, o, { units: [{ component: "PLASMA", expiresInDays: 200 }] });
    const stock = await stockSummary();
    const ap = stock.find((s) => s.bloodGroup === "A_POS")!;
    expect(ap.available).toBe(2);
    expect(ap.byComponent.RBC).toBe(1);
    expect(ap.level).toBe("LOW"); // default threshold 5
    expect(stock.find((s) => s.bloodGroup === "B_POS")!.level).toBe("OUT");
    const unit = await db.inventoryUnit.findFirstOrThrow({ where: { donorId: a.id } });
    await changeUnitStatus(staff, unit.id, "reserve", undefined);
    const after = (await stockSummary()).find((s) => s.bloodGroup === "A_POS")!;
    expect(after.available).toBe(1);
    expect(after.reserved).toBe(1);
  });

  it("expires due units with a ledger event at the expiry instant, excluding them from stock", async () => {
    const staff = await createUser("STAFF");
    const donor = await makeDonor(staff);
    await donate(staff, donor, { units: [{ expiresInDays: 1 }] });
    const unit = await db.inventoryUnit.findFirstOrThrow();
    const later = new Date(unit.expiresAt.getTime() + 1000);
    expect(await expireDueUnits(later)).toBe(1);
    expect(await expireDueUnits(later)).toBe(0); // idempotent
    const u = await db.inventoryUnit.findUniqueOrThrow({ where: { id: unit.id } });
    expect(u.status).toBe("EXPIRED");
    const ev = await db.inventoryEvent.findFirstOrThrow({ where: { unitId: unit.id, type: "EXPIRED" } });
    expect(ev.effectiveAt.getTime()).toBe(unit.expiresAt.getTime());
    expect(ev.stockDelta).toBe(-1);
    expect((await stockSummary(undefined, later)).find((s) => s.bloodGroup === "A_POS")!.available).toBe(0);
  });

  it("lists near-expiry units within the configured window", async () => {
    const staff = await createUser("STAFF");
    const donor = await makeDonor(staff);
    await donate(staff, donor, { units: [{ expiresInDays: 3 }, { component: "PLASMA", expiresInDays: 100 }] });
    const near = await nearExpiryUnits(await getSettings());
    expect(near).toHaveLength(1);
    expect(near[0].component).toBe("WHOLE_BLOOD");
  });

  it("discarding requires a reason; disposing an expired unit does not double-count stock", async () => {
    const staff = await createUser("STAFF");
    const donor = await makeDonor(staff);
    await donate(staff, donor, { units: [{ expiresInDays: 1 }] });
    const unit = await db.inventoryUnit.findFirstOrThrow();
    await expect(changeUnitStatus(staff, unit.id, "discard", "")).rejects.toMatchObject({ code: "VALIDATION" });
    await expireDueUnits(new Date(unit.expiresAt.getTime() + 1));
    await changeUnitStatus(staff, unit.id, "discard", "Expired — disposed");
    const sum = await db.inventoryEvent.aggregate({ where: { unitId: unit.id }, _sum: { stockDelta: true } });
    expect(sum._sum.stockDelta).toBe(0); // +1 collected, -1 expired, 0 disposal
    await expect(changeUnitStatus(staff, unit.id, "reserve", undefined)).rejects.toMatchObject({ code: "CONFLICT" });
  });
});
