import { beforeEach, describe, expect, it } from "vitest";
import { AppError } from "@/server/errors";
import { archiveDonor, setDonorAvailability, setDonorConsent } from "@/server/services/donors";
import { findPublicDonors, publicCities, publicDonorSearch, publicSearchSchema } from "@/server/services/public-search";
import { getSettings } from "@/server/services/settings";
import { db } from "@/server/db";
import type { Actor } from "@/server/audit";
import { createUser, resetDb } from "./helpers";
import { donate, makeDonor } from "./factories";

beforeEach(resetDb);

const LAHORE = { latitude: 31.5204, longitude: 74.3587 };

/** Consenting, available, eligible donor (override any field). */
function listed(actor: Actor, over: Record<string, unknown> = {}) {
  return makeDonor(actor, { publicConsent: "on", isAvailable: "on", city: "Lahore", area: "Gulberg", ...over });
}

const search = (raw: Record<string, unknown>) => findPublicDonors(publicSearchSchema.parse(raw));

describe("public donor search", () => {
  it("returns exact matches first, then compatible groups, and never incompatible ones", async () => {
    const admin = await createUser();
    await listed(admin, { fullName: "Oscar Neg", bloodGroup: "O_NEG" });
    await listed(admin, { fullName: "Amir Pos", bloodGroup: "A_POS" });
    await listed(admin, { fullName: "Opal Pos", bloodGroup: "O_POS" });
    await listed(admin, { fullName: "Ana Neg", bloodGroup: "A_NEG" });
    await listed(admin, { fullName: "Bilal B", bloodGroup: "B_POS" });
    await listed(admin, { fullName: "Abby AB", bloodGroup: "AB_POS" });

    const r = await search({ bloodGroup: "A_POS", city: "lahore" });
    expect(r.donors.map((d) => d.bloodGroupLabel)).toEqual(["A+", "A-", "O+", "O-"]);
    expect(r.donors[0].matchType).toBe("EXACT");
    expect(r.donors.slice(1).every((d) => d.matchType === "COMPATIBLE")).toBe(true);
    expect(r.compatibleGroups.map((g) => g.label)).toEqual(["A+", "A-", "O+", "O-"]);

    const oneg = await search({ bloodGroup: "O_NEG", city: "Lahore" });
    expect(oneg.donors.map((d) => d.displayName)).toEqual(["Oscar Neg"]);
    const abpos = await search({ bloodGroup: "AB_POS", city: "Lahore" });
    expect(abpos.donors).toHaveLength(6);
    expect(abpos.donors[0].bloodGroupLabel).toBe("AB+");
  });

  it("excludes non-consenting, unavailable, archived, recently donated and under-age donors", async () => {
    const admin = await createUser();
    await listed(admin, { fullName: "Visible Donor" });
    await makeDonor(admin, { fullName: "No Consent", city: "Lahore", isAvailable: "on" });
    await listed(admin, { fullName: "Unavailable", isAvailable: undefined });
    const archived = await listed(admin, { fullName: "Archived" });
    await archiveDonor(admin, archived.id, "Moved abroad");
    const recent = await listed(admin, { fullName: "Recent Donor" });
    await donate(admin, recent, { daysAgo: 10, override: true });
    await listed(admin, { fullName: "Too Young", dateOfBirth: `${new Date().getFullYear() - 16}-01-01` });

    const r = await search({ bloodGroup: "A_POS", city: "Lahore" });
    expect(r.donors.map((d) => d.displayName)).toEqual(["Visible Donor"]);
  });

  it("respects consent withdrawal and availability changes immediately", async () => {
    const admin = await createUser();
    const d = await listed(admin, { fullName: "Changeable" });
    expect((await search({ bloodGroup: "A_POS", city: "Lahore" })).donors).toHaveLength(1);
    await setDonorConsent(admin, d.id, false);
    expect((await search({ bloodGroup: "A_POS", city: "Lahore" })).donors).toHaveLength(0);
    await setDonorConsent(admin, d.id, true);
    await setDonorAvailability(admin, d.id, false);
    expect((await search({ bloodGroup: "A_POS", city: "Lahore" })).donors).toHaveLength(0);
  });

  it("ranks by distance, then same area, then same city, without inventing distances", async () => {
    const admin = await createUser();
    await listed(admin, { fullName: "Far In City", area: "Johar Town", latitude: "31.4697", longitude: "74.2728" }); // ~10 km
    await listed(admin, { fullName: "Near", area: "Model Town", latitude: "31.5250", longitude: "74.3600" }); // ~0.5 km
    await listed(admin, { fullName: "Same Area No Coords", area: "Gulberg" });
    await listed(admin, { fullName: "Same City No Coords", area: "Cantt" });
    await listed(admin, { fullName: "Other City", city: "Karachi", area: "Clifton" });

    const withLoc = await search({ bloodGroup: "A_POS", city: "Lahore", area: "gulberg", ...LAHORE });
    expect(withLoc.donors.map((d) => d.displayName)).toEqual(["Near", "Far In City", "Same Area No Coords", "Same City No Coords"]);
    expect(withLoc.donors[0].distanceKm).toBe(0.5);
    expect(withLoc.donors[1].distanceKm).toBeGreaterThanOrEqual(9);
    expect(withLoc.donors[2].distanceKm).toBeNull();
    expect(withLoc.usedLocation).toBe(true);

    const manual = await search({ bloodGroup: "A_POS", city: "Lahore", area: "Gulberg" });
    expect(manual.donors[0].displayName).toBe("Same Area No Coords");
    expect(manual.donors.every((d) => d.distanceKm === null)).toBe(true);
    expect(manual.usedLocation).toBe(false);

    // Location only (no city): donors within the configured radius.
    const locOnly = await search({ bloodGroup: "A_POS", ...LAHORE });
    expect(locOnly.donors.map((d) => d.displayName)).toEqual(["Near", "Far In City"]);
  });

  it("exact matches outrank closer compatible donors", async () => {
    const admin = await createUser();
    await listed(admin, { fullName: "Close O-", bloodGroup: "O_NEG", latitude: "31.5204", longitude: "74.3587" });
    await listed(admin, { fullName: "Far A+", bloodGroup: "A_POS", latitude: "31.4697", longitude: "74.2728" });
    const r = await search({ bloodGroup: "A_POS", ...LAHORE });
    expect(r.donors.map((d) => d.displayName)).toEqual(["Far A+", "Close O-"]);
  });

  it("exposes only the public DTO — no private fields", async () => {
    const admin = await createUser();
    const d = await listed(admin, {
      fullName: "Private Person",
      publicDisplayName: "Volunteer P",
      email: "private@example.test",
      address: "House 12, Secret Street",
      medicalNotes: "Confidential note",
      latitude: "31.52111",
      longitude: "74.35999",
      phone: "+923001234567",
      whatsapp: "+923001234567",
    });
    const r = await search({ bloodGroup: "A_POS", city: "Lahore", area: "Gulberg", ...LAHORE });
    expect(r.donors).toHaveLength(1);
    const card = r.donors[0];
    expect(Object.keys(card).sort()).toEqual(
      ["area", "available", "bloodGroup", "bloodGroupLabel", "city", "displayName", "distanceKm", "eligible", "matchType", "phoneDisplay", "telHref", "whatsappHref"].sort(),
    );
    expect(card.displayName).toBe("Volunteer P");
    const json = JSON.stringify(r);
    for (const secret of [d.id, "private@example.test", "Secret Street", "Confidential", "31.52111", "74.35999", "1990-01-01", "Private Person"]) {
      expect(json).not.toContain(secret);
    }
    expect(card.telHref).toBe("tel:+923001234567");
    expect(card.whatsappHref).toBe(
      `https://wa.me/923001234567?text=${encodeURIComponent("Hello, I found your contact through a blood donor search. I am looking for A+ blood in Gulberg, Lahore. Would you be available to help? Thank you.")}`,
    );
  });

  it("omits the WhatsApp link when no WhatsApp number was shared", async () => {
    const admin = await createUser();
    await listed(admin, { whatsapp: "" });
    const r = await search({ bloodGroup: "A_POS", city: "Lahore" });
    expect(r.donors[0].whatsappHref).toBeNull();
  });

  it("applies the configured result limit", async () => {
    const admin = await createUser();
    await getSettings();
    await db.bloodBankSettings.update({ where: { id: 1 }, data: { publicResultLimit: 5 } });
    const limit = 5;
    for (let i = 0; i < limit + 2; i++) await listed(admin);
    const r = await search({ bloodGroup: "A_POS", city: "Lahore" });
    expect(r.donors).toHaveLength(limit);
    expect(r.truncated).toBe(true);
  });

  it("validates input and requires a city or location", async () => {
    expect(publicSearchSchema.safeParse({ bloodGroup: "A_POS" }).success).toBe(false);
    expect(publicSearchSchema.safeParse({ bloodGroup: "Z", city: "Lahore" }).success).toBe(false);
    expect(publicSearchSchema.safeParse({ bloodGroup: "A_POS", latitude: "", longitude: "", city: "x" }).data?.latitude).toBeUndefined();
    expect(publicSearchSchema.safeParse({ bloodGroup: "A_POS", latitude: "100", longitude: "0" }).success).toBe(false);
    expect(publicSearchSchema.safeParse({ bloodGroup: "A_POS", city: "x".repeat(81) }).success).toBe(false);
    const e = await publicDonorSearch("ip-validate", { bloodGroup: "A_POS" }).catch((x) => x);
    expect(e).toBeInstanceOf(AppError);
    expect(e.fieldErrors.city).toBeDefined();
  });

  it("rate-limits searches per client (burst and sustained windows)", async () => {
    const raw = { bloodGroup: "A_POS", city: "Lahore" };
    const t0 = new Date("2026-12-01T10:00:00Z");
    for (let i = 0; i < 5; i++) await publicDonorSearch("ip-burst", raw, t0);
    await expect(publicDonorSearch("ip-burst", raw, t0)).rejects.toMatchObject({ code: "RATE_LIMITED" });
    // A different client is unaffected.
    await expect(publicDonorSearch("ip-other", raw, t0)).resolves.toBeDefined();

    // Sustained: 20 per 10 minutes even when spaced beyond the burst window.
    let t = new Date("2026-12-02T10:00:00Z").getTime();
    for (let i = 0; i < 20; i++) {
      await publicDonorSearch("ip-sustained", raw, new Date(t));
      t += 25_000;
    }
    await expect(publicDonorSearch("ip-sustained", raw, new Date(t + 6_000))).rejects.toMatchObject({ code: "RATE_LIMITED" });
  });

  it("suggests only cities of listable donors", async () => {
    const admin = await createUser();
    await listed(admin, { city: "Lahore" });
    await makeDonor(admin, { city: "Hiddenville" });
    expect(await publicCities()).toEqual(["Lahore"]);
  });
});
