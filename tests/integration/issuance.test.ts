import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { AppError } from "@/server/errors";
import { issueBlood, reverseIssuance } from "@/server/services/issuance";
import { changeUnitStatus, stockSummary } from "@/server/services/inventory";
import { createUser, resetDb } from "./helpers";
import { donate, makeDonor, today } from "./factories";
import type { Actor } from "@/server/audit";

beforeEach(resetDb);

async function request(actor: Actor, over: Record<string, unknown> = {}) {
  return issueBlood(actor, {
    submissionKey: randomUUID(),
    patientName: "Test Patient",
    hospital: "General Hospital",
    bloodGroup: "A_POS",
    component: "WHOLE_BLOOD",
    units: 1,
    issueDate: await today(),
    purpose: "Surgery",
    ...over,
  });
}

/** Creates `expiries.length` A+ whole-blood units expiring in the given number of days. */
async function stockUp(actor: Actor, expiries: number[], group = "A_POS") {
  const donor = await makeDonor(actor, { bloodGroup: group });
  for (const days of expiries) {
    await donate(actor, donor, { units: [{ expiresInDays: days }], override: true });
  }
}

describe("issuance", () => {
  it("issues using FEFO — earliest expiry first", async () => {
    const staff = await createUser("STAFF");
    await stockUp(staff, [20, 5, 12]);
    const res = await request(staff, { units: 2 });
    const units = await db.inventoryUnit.findMany({ where: { status: "USED" }, orderBy: { expiresAt: "asc" } });
    expect(units).toHaveLength(2);
    const remaining = await db.inventoryUnit.findFirstOrThrow({ where: { status: "AVAILABLE" } });
    expect(Math.max(...units.map((u) => u.expiresAt.getTime()))).toBeLessThan(remaining.expiresAt.getTime());
    expect(res.bagIds).toHaveLength(2);
    expect(await db.inventoryEvent.count({ where: { type: "ISSUED", stockDelta: -1 } })).toBe(2);
    const iss = await db.bloodIssuance.findUniqueOrThrow({ where: { id: res.issuanceId } });
    expect(iss.issuedById).toBe(staff.id);
  });

  it("rejects requests larger than available stock without issuing anything", async () => {
    const staff = await createUser("STAFF");
    await stockUp(staff, [10, 11]);
    const e = await request(staff, { units: 3 }).catch((x) => x);
    expect(e).toBeInstanceOf(AppError);
    expect(e.code).toBe("INSUFFICIENT_STOCK");
    expect(await db.inventoryUnit.count({ where: { status: "USED" } })).toBe(0);
    expect(await db.bloodIssuance.count()).toBe(0);
  });

  it("never allocates expired, reserved, or other-component/group units", async () => {
    const staff = await createUser("STAFF");
    await stockUp(staff, [1, 10]);
    await stockUp(staff, [10], "O_NEG");
    const [soon, later] = await db.inventoryUnit.findMany({ where: { bloodGroup: "A_POS" }, orderBy: { expiresAt: "asc" } });
    // make the earliest one expired, and reserve the other
    await db.inventoryUnit.update({ where: { id: soon.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await changeUnitStatus(staff, later.id, "reserve", undefined);
    const e = await request(staff).catch((x) => x);
    expect(e.code).toBe("INSUFFICIENT_STOCK");
    expect((await db.inventoryUnit.findUniqueOrThrow({ where: { id: soon.id } })).status).toBe("EXPIRED");
    const plasma = await request(staff, { component: "PLASMA" }).catch((x) => x);
    expect(plasma.code).toBe("INSUFFICIENT_STOCK");
  });

  it("prevents duplicate processing of the same submission", async () => {
    const staff = await createUser("STAFF");
    await stockUp(staff, [10, 11, 12]);
    const key = randomUUID();
    const [a, b] = await Promise.all([request(staff, { submissionKey: key }), request(staff, { submissionKey: key })]);
    expect(a.issuanceId).toBe(b.issuanceId);
    expect(await db.bloodIssuance.count()).toBe(1);
    expect(await db.inventoryUnit.count({ where: { status: "USED" } })).toBe(1);
  });

  it("concurrent requests never allocate the same bag twice", async () => {
    const staff = await createUser("STAFF");
    await stockUp(staff, [5, 6, 7, 8, 9]);
    const results = await Promise.allSettled(Array.from({ length: 8 }, () => request(staff, { units: 2 })));
    const ok = results.filter((r) => r.status === "fulfilled");
    expect(ok.length).toBe(2); // 5 units → only two requests of 2 can succeed
    const allocations = await db.issuanceAllocation.findMany();
    expect(allocations).toHaveLength(4);
    expect(new Set(allocations.map((a) => a.unitId)).size).toBe(4);
    for (const r of results) {
      if (r.status === "rejected") expect((r.reason as AppError).code).toMatch(/INSUFFICIENT_STOCK|CONFLICT/);
    }
  });

  it("the database refuses a second active allocation for one unit", async () => {
    const staff = await createUser("STAFF");
    await stockUp(staff, [10, 11]);
    const res = await request(staff);
    const alloc = await db.issuanceAllocation.findFirstOrThrow({ where: { issuanceId: res.issuanceId } });
    const other = await request(staff);
    await expect(db.issuanceAllocation.create({ data: { issuanceId: other.issuanceId, unitId: alloc.unitId, activeUnitId: alloc.unitId } })).rejects.toThrow();
  });

  it("validates input and future dates", async () => {
    const staff = await createUser("STAFF");
    expect((await request(staff, { units: 0 }).catch((x) => x)).fieldErrors.units).toBeDefined();
    expect((await request(staff, { bloodGroup: "Z" }).catch((x) => x)).fieldErrors.bloodGroup).toBeDefined();
    expect((await request(staff, { issueDate: "2999-01-01" }).catch((x) => x)).fieldErrors.issueDate).toBeDefined();
  });
});

describe("reversal", () => {
  it("returns in-date units to stock, preserves history and allows re-issue", async () => {
    const admin = await createUser("ADMIN");
    const staff = await createUser("STAFF");
    await stockUp(admin, [10, 11]);
    const res = await request(staff, { units: 2 });
    await expect(reverseIssuance(staff, res.issuanceId, { reason: "Patient transferred", disposition: "RETURN" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    const r = await reverseIssuance(admin, res.issuanceId, { reason: "Patient transferred", disposition: "RETURN" });
    expect(r).toEqual({ returned: 2, discarded: 0 });
    const iss = await db.bloodIssuance.findUniqueOrThrow({ where: { id: res.issuanceId }, include: { allocations: true } });
    expect(iss.status).toBe("REVERSED");
    expect(iss.allocations).toHaveLength(2); // history kept
    expect(iss.allocations.every((a) => a.activeUnitId === null && a.releasedAt)).toBe(true);
    expect((await stockSummary()).find((s) => s.bloodGroup === "A_POS")!.available).toBe(2);
    await expect(reverseIssuance(admin, res.issuanceId, { reason: "again please", disposition: "RETURN" })).rejects.toMatchObject({ code: "CONFLICT" });
    const again = await request(staff, { units: 2 });
    expect(again.bagIds.sort()).toEqual(res.bagIds.sort());
    const sum = await db.inventoryEvent.aggregate({ _sum: { stockDelta: true } });
    expect(sum._sum.stockDelta).toBe(0); // +2 collected −2 issued +2 returned −2 issued
  });

  it("discard disposition removes units without double-counting stock", async () => {
    const admin = await createUser("ADMIN");
    await stockUp(admin, [10]);
    const res = await request(admin);
    await reverseIssuance(admin, res.issuanceId, { reason: "Cold chain broken", disposition: "DISCARD" });
    const unit = await db.inventoryUnit.findFirstOrThrow();
    expect(unit.status).toBe("DISCARDED");
    const sum = await db.inventoryEvent.aggregate({ _sum: { stockDelta: true } });
    expect(sum._sum.stockDelta).toBe(0);
  });
});
