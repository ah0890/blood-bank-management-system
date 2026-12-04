import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { AppError } from "@/server/errors";
import {
  archiveDonor,
  createDonor,
  deleteDonor,
  getDonor,
  listDonors,
  restoreDonor,
  setDonorAvailability,
  setDonorConsent,
  updateDonor,
} from "@/server/services/donors";
import { getSettings } from "@/server/services/settings";
import { businessDayRange, shiftBusinessDate, todayBusinessDate } from "@/lib/domain/dates";
import { createUser, resetDb } from "./helpers";

export const validDonor = (over: Record<string, unknown> = {}) => ({
  fullName: "Ayesha Test",
  bloodGroup: "A_POS",
  dateOfBirth: "1990-05-10",
  phone: "+92 300 1112233",
  city: "Lahore",
  area: "Gulberg",
  isAvailable: "on",
  ...over,
});

beforeEach(resetDb);

describe("donor registration & validation", () => {
  it("registers a valid donor with consent OFF by default", async () => {
    const admin = await createUser("ADMIN");
    const d = await createDonor(admin, validDonor());
    expect(d.phone).toBe("+923001112233");
    expect(d.cityKey).toBe("lahore");
    expect(d.publicConsent).toBe(false);
    expect(d.consentGivenAt).toBeNull();
    expect(await db.auditLog.count({ where: { action: "donor.create", entityId: d.id } })).toBe(1);
  });

  it("rejects an invalid blood group", async () => {
    const admin = await createUser("ADMIN");
    const e = await createDonor(admin, validDonor({ bloodGroup: "C+" })).catch((x) => x);
    expect(e).toBeInstanceOf(AppError);
    expect(e.fieldErrors.bloodGroup).toBeDefined();
  });

  it("rejects phone numbers without an explicit country code", async () => {
    const admin = await createUser("ADMIN");
    const e = await createDonor(admin, validDonor({ phone: "0300 1112233" })).catch((x) => x);
    expect(e.fieldErrors.phone[0]).toMatch(/international format/);
    const e2 = await createDonor(admin, validDonor({ whatsapp: "12ab" })).catch((x) => x);
    expect(e2.fieldErrors.whatsapp).toBeDefined();
  });

  it("requires both coordinates or neither, and valid dates", async () => {
    const admin = await createUser("ADMIN");
    const e = await createDonor(admin, validDonor({ latitude: "31.5" })).catch((x) => x);
    expect(e.fieldErrors.longitude).toBeDefined();
    const e2 = await createDonor(admin, validDonor({ dateOfBirth: "2001-02-30" })).catch((x) => x);
    expect(e2.fieldErrors.dateOfBirth).toBeDefined();
  });

  it("records consent timestamp when consent is given", async () => {
    const admin = await createUser("ADMIN");
    const d = await createDonor(admin, validDonor({ publicConsent: "on" }));
    expect(d.publicConsent).toBe(true);
    expect(d.consentGivenAt).toBeInstanceOf(Date);
  });
});

describe("consent and availability", () => {
  it("withdrawal is recorded with a timestamp and audited", async () => {
    const admin = await createUser("ADMIN");
    const d = await createDonor(admin, validDonor({ publicConsent: "on" }));
    await setDonorConsent(admin, d.id, false);
    const after = await db.donor.findUniqueOrThrow({ where: { id: d.id } });
    expect(after.publicConsent).toBe(false);
    expect(after.consentWithdrawnAt).toBeInstanceOf(Date);
    expect(await db.auditLog.count({ where: { action: "donor.consent_withdrawn", entityId: d.id } })).toBe(1);
  });

  it("editing a donor can withdraw consent", async () => {
    const staff = await createUser("STAFF");
    const d = await createDonor(staff, validDonor({ publicConsent: "on" }));
    await updateDonor(staff, d.id, validDonor({ publicConsent: undefined }));
    const after = await db.donor.findUniqueOrThrow({ where: { id: d.id } });
    expect(after.publicConsent).toBe(false);
    expect(after.consentWithdrawnAt).not.toBeNull();
  });

  it("availability toggles independently of eligibility", async () => {
    const staff = await createUser("STAFF");
    const d = await createDonor(staff, validDonor());
    await setDonorAvailability(staff, d.id, false);
    const r = await getDonor(d.id);
    expect(r!.donor.isAvailable).toBe(false);
    expect(r!.eligibility.eligible).toBe(true);
  });
});

describe("blood group correction workflow", () => {
  it("staff cannot change blood group", async () => {
    const staff = await createUser("STAFF");
    const d = await createDonor(staff, validDonor());
    const e = await updateDonor(staff, d.id, validDonor({ bloodGroup: "B_POS", bloodGroupCorrectionReason: "lab retest" })).catch((x) => x);
    expect(e.code).toBe("FORBIDDEN");
  });
  it("admin must give a reason, and the correction is audited", async () => {
    const admin = await createUser("ADMIN");
    const d = await createDonor(admin, validDonor());
    const e = await updateDonor(admin, d.id, validDonor({ bloodGroup: "B_POS" })).catch((x) => x);
    expect(e.fieldErrors.bloodGroupCorrectionReason).toBeDefined();
    await updateDonor(admin, d.id, validDonor({ bloodGroup: "B_POS", bloodGroupCorrectionReason: "Lab retest confirmed B+" }));
    expect((await db.donor.findUniqueOrThrow({ where: { id: d.id } })).bloodGroup).toBe("B_POS");
    expect(await db.auditLog.count({ where: { action: "donor.blood_group_corrected" } })).toBe(1);
  });
});

describe("deletion safeguards", () => {
  it("only admins can delete, and only donors without donations", async () => {
    const admin = await createUser("ADMIN");
    const staff = await createUser("STAFF");
    const d = await createDonor(admin, validDonor());
    await expect(deleteDonor(staff, d.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await db.donation.create({ data: { reference: "DON-X", donorId: d.id, bloodGroup: "A_POS", donatedAt: new Date(), submissionKey: crypto.randomUUID() } });
    await expect(deleteDonor(admin, d.id)).rejects.toMatchObject({ code: "CONFLICT" });
    const d2 = await createDonor(admin, validDonor({ fullName: "No History" }));
    await deleteDonor(admin, d2.id);
    expect(await db.donor.findUnique({ where: { id: d2.id } })).toBeNull();
  });

  it("archiving withdraws consent and availability; restore does not re-grant consent", async () => {
    const admin = await createUser("ADMIN");
    const d = await createDonor(admin, validDonor({ publicConsent: "on" }));
    await archiveDonor(admin, d.id, "Donor requested removal");
    let row = await db.donor.findUniqueOrThrow({ where: { id: d.id } });
    expect(row.archivedAt).not.toBeNull();
    expect(row.publicConsent).toBe(false);
    expect(row.isAvailable).toBe(false);
    expect((await listDonors({})).total).toBe(0);
    await restoreDonor(admin, d.id);
    row = await db.donor.findUniqueOrThrow({ where: { id: d.id } });
    expect(row.archivedAt).toBeNull();
    expect(row.publicConsent).toBe(false);
  });
});

describe("listing filters", () => {
  it("filters by eligibility at the 90-day boundary, availability and group", async () => {
    const admin = await createUser("ADMIN");
    const s = await getSettings();
    const today = todayBusinessDate(s.timezone);
    const at = (daysAgo: number) => new Date(businessDayRange(shiftBusinessDate(today, -daysAgo), s.timezone).start.getTime() + 12 * 3600_000);
    const exactly90 = await createDonor(admin, validDonor({ fullName: "Boundary 90" }));
    const only89 = await createDonor(admin, validDonor({ fullName: "Recent 89" }));
    const never = await createDonor(admin, validDonor({ fullName: "Never", bloodGroup: "O_NEG", isAvailable: undefined }));
    await db.donor.update({ where: { id: exactly90.id }, data: { lastDonationAt: at(90) } });
    await db.donor.update({ where: { id: only89.id }, data: { lastDonationAt: at(89) } });

    const eligible = await listDonors({ eligibility: "eligible" });
    expect(eligible.rows.map((r) => r.fullName).sort()).toEqual(["Boundary 90", "Never"]);
    const ineligible = await listDonors({ eligibility: "ineligible" });
    expect(ineligible.rows.map((r) => r.fullName)).toEqual(["Recent 89"]);
    expect((await listDonors({ availability: "unavailable" })).rows.map((r) => r.id)).toEqual([never.id]);
    expect((await listDonors({ bloodGroup: "O-" })).rows.map((r) => r.id)).toEqual([never.id]);
    expect((await listDonors({ q: "1112233" })).total).toBe(3);
  });
});
