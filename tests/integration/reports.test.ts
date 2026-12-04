import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { AppError } from "@/server/errors";
import { issueBlood, reverseIssuance } from "@/server/services/issuance";
import { changeUnitStatus } from "@/server/services/inventory";
import { addedVsIssuedTrend, dailyReport, groupActivity } from "@/server/services/reports";
import { reportCsv, reportPdf } from "@/server/services/report-export";
import { shiftBusinessDate } from "@/lib/domain/dates";
import { createUser, resetDb } from "./helpers";
import { donate, makeDonor, today } from "./factories";

beforeEach(resetDb);

/**
 * Timeline (business dates relative to today, T):
 *   T-3  two A+ plasma units collected
 *   T-1  one A+ plasma unit issued
 *   T    one A+ whole-blood unit collected, then discarded; the T-1 issuance is reversed (unit returned)
 */
async function scenario() {
  const admin = await createUser("ADMIN");
  const donor = await makeDonor(admin, { bloodGroup: "A_POS", fullName: "Zara Confidential" });
  const t = await today();
  await donate(admin, donor, { daysAgo: 3, units: [{}, {}], override: true });
  const iss = await issueBlood(admin, {
    submissionKey: randomUUID(),
    patientName: "Private Patient",
    hospital: "General Hospital",
    bloodGroup: "A_POS",
    component: "PLASMA",
    units: 1,
    issueDate: shiftBusinessDate(t, -1),
    purpose: "Surgery",
  });
  return { admin, donor, t, iss };
}

describe("daily reports", () => {
  it("computes opening, added, issued, net change and closing per day from the ledger", async () => {
    const { t } = await scenario();

    const d3 = await dailyReport(shiftBusinessDate(t, -3));
    expect(d3.totals).toMatchObject({ opening: 0, added: 2, issued: 0, netChange: 2, closing: 2 });
    expect(d3.byGroup.A_POS).toMatchObject({ added: 2, closing: 2 });
    expect(d3.byComponent.PLASMA).toMatchObject({ added: 2, closing: 2 });
    expect(d3.byGroup.O_NEG.closing).toBe(0);

    const d2 = await dailyReport(shiftBusinessDate(t, -2));
    expect(d2.totals).toMatchObject({ opening: 2, added: 0, issued: 0, netChange: 0, closing: 2 });

    const d1 = await dailyReport(shiftBusinessDate(t, -1));
    expect(d1.totals).toMatchObject({ opening: 2, added: 0, issued: 1, netChange: -1, closing: 1 });
    expect(d1.isToday).toBe(false);
  });

  it("keeps historical days accurate after later activity, and counts returns and discards", async () => {
    const { admin, donor, t, iss } = await scenario();
    const before = await dailyReport(shiftBusinessDate(t, -1));

    await donate(admin, donor, { override: true });
    const unit = await db.inventoryUnit.findFirstOrThrow({ where: { component: "WHOLE_BLOOD" } });
    await changeUnitStatus(admin, unit.id, "discard", "Broken seal");
    await reverseIssuance(admin, iss.issuanceId, { reason: "Not required by ward", disposition: "RETURN" });

    expect(await dailyReport(shiftBusinessDate(t, -1))).toMatchObject({ totals: before.totals });

    const now = await dailyReport(undefined);
    expect(now.date).toBe(t);
    expect(now.isToday).toBe(true);
    expect(now.totals).toMatchObject({ opening: 1, added: 1, issued: 0, returned: 1, discarded: 1, expired: 0, netChange: 1, closing: 2 });
    const r = now.totals;
    expect(r.opening + r.added - r.issued + r.returned - r.expired - r.discarded).toBe(r.closing);
    // Closing matches live stock.
    expect(await db.inventoryUnit.count({ where: { status: { in: ["AVAILABLE", "RESERVED"] } } })).toBe(r.closing);
  });

  it("filters by component", async () => {
    const { admin, donor, t } = await scenario();
    await donate(admin, donor, { override: true }); // whole blood today
    const plasma = await dailyReport(t, "PLASMA");
    expect(plasma.component).toBe("PLASMA");
    expect(plasma.totals).toMatchObject({ added: 0, closing: 1 });
    const wb = await dailyReport(t, "WHOLE_BLOOD");
    expect(wb.totals).toMatchObject({ opening: 0, added: 1, closing: 1 });
    expect((await dailyReport(t, "NONSENSE")).component).toBeNull();
  });

  it("rejects future and malformed dates", async () => {
    const t = await today();
    await expect(dailyReport(shiftBusinessDate(t, 1))).rejects.toBeInstanceOf(AppError);
    await expect(dailyReport("2026-02-31")).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(dailyReport("not-a-date")).rejects.toMatchObject({ code: "VALIDATION" });
  });

  it("builds added-vs-issued trends and group activity", async () => {
    const { t } = await scenario();
    const trend = await addedVsIssuedTrend(t, 7);
    expect(trend).toHaveLength(7);
    expect(trend[6].date).toBe(t);
    expect(trend.find((p) => p.date === shiftBusinessDate(t, -3))).toMatchObject({ added: 2, issued: 0 });
    expect(trend.find((p) => p.date === shiftBusinessDate(t, -1))).toMatchObject({ added: 0, issued: 1 });
    expect(await addedVsIssuedTrend(t, 30)).toHaveLength(30);
    const groups = await groupActivity(t, 30);
    expect(groups.find((g) => g.bloodGroup === "A_POS")).toMatchObject({ added: 2, issued: 1 });
    expect(groups).toHaveLength(8);
  });

  it("exports CSV with aggregate figures only", async () => {
    const { t } = await scenario();
    const csv = reportCsv(await dailyReport(shiftBusinessDate(t, -1)));
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv).toContain("Blood group,Opening,Added,Issued,Net change,Returned,Expired,Discarded,Closing");
    expect(csv).toContain("A+,2,0,1,-1,0,0,0,1");
    expect(csv).toContain("Total,2,0,1,-1,0,0,0,1");
    expect(csv).toContain("Component,Opening");
    expect(csv).not.toContain("Zara");
    expect(csv).not.toContain("Private Patient");
    expect(csv.split("\r\n").length).toBeGreaterThan(15);
  });

  it("generates a PDF", async () => {
    const { t } = await scenario();
    const report = await dailyReport(t);
    const pdf = await reportPdf(report, await addedVsIssuedTrend(t, 7));
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.length).toBeGreaterThan(2000);
  });
});
