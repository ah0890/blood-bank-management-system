import { describe, expect, it } from "vitest";
import {
  ageOn,
  businessDayRange,
  daysBetweenBusinessDates,
  expiryBusinessDate,
  expiryInstant,
  parseIsoDate,
  transactionInstant,
} from "@/lib/domain/dates";
import { eligibilityDbBounds, evaluateEligibility, type EligibilityPolicy } from "@/lib/domain/eligibility";
import { boundingBox, haversineKm, isValidCoordinates, publicDistanceKm } from "@/lib/domain/geo";
import { formatPhoneForDisplay, normalizePhone, telHref, whatsappHref, whatsappMessage } from "@/lib/domain/phone";
import { compareFefo, isIssuable, isNearExpiry, stockLevel, validateExpiry } from "@/lib/domain/inventory";
import { csvCell, searchKey, toCsv } from "@/lib/domain/text";

const TZ = "Asia/Karachi"; // UTC+5, no DST
const policy: EligibilityPolicy = { donationIntervalDays: 90, minDonorAge: 18, maxDonorAge: 65, timezone: TZ };
const NOW = new Date("2026-06-15T07:00:00Z"); // 12:00 in Karachi on 2026-06-15
const DOB = new Date(Date.UTC(1990, 0, 1));

describe("business dates", () => {
  it("computes day boundaries in the configured timezone", () => {
    const { start, end } = businessDayRange("2026-06-15", TZ);
    expect(start.toISOString()).toBe("2026-06-14T19:00:00.000Z");
    expect(end.toISOString()).toBe("2026-06-15T19:00:00.000Z");
  });
  it("rejects impossible dates", () => {
    expect(parseIsoDate("2026-02-30")).toBeNull();
    expect(parseIsoDate("2026-13-01")).toBeNull();
    expect(parseIsoDate("15-06-2026")).toBeNull();
    expect(parseIsoDate("2028-02-29")).not.toBeNull();
  });
  it("uses now for today and local noon for past dates", () => {
    expect(transactionInstant("2026-06-15", TZ, NOW)).toEqual(NOW);
    expect(transactionInstant("2026-06-10", TZ, NOW).toISOString()).toBe("2026-06-10T07:00:00.000Z");
  });
  it("expiry date means usable through the end of that day", () => {
    const exp = expiryInstant("2026-07-01", TZ);
    expect(exp.toISOString()).toBe("2026-07-01T19:00:00.000Z");
    expect(expiryBusinessDate(exp, TZ)).toBe("2026-07-01");
  });
  it("counts calendar days and ages", () => {
    expect(daysBetweenBusinessDates("2026-03-17", "2026-06-15")).toBe(90);
    expect(ageOn("2008-06-15", "2026-06-15")).toBe(18);
    expect(ageOn("2008-06-16", "2026-06-15")).toBe(17);
  });
});

describe("eligibility", () => {
  const at = (iso: string) => new Date(iso);
  it("never-donated adult is eligible", () => {
    expect(evaluateEligibility({ lastDonationAt: null, dateOfBirth: DOB }, policy, NOW).eligible).toBe(true);
  });
  it("donation 89 days ago is NOT eligible", () => {
    // 2026-03-18 is 89 days before 2026-06-15
    const r = evaluateEligibility({ lastDonationAt: at("2026-03-18T07:00:00Z"), dateOfBirth: DOB }, policy, NOW);
    expect(r.eligible).toBe(false);
    expect(r.reasons).toContain("RECENT_DONATION");
    expect(r.daysSinceLastDonation).toBe(89);
    expect(r.nextEligibleDate).toBe("2026-06-16");
  });
  it("donation exactly 90 days ago IS eligible (boundary)", () => {
    const r = evaluateEligibility({ lastDonationAt: at("2026-03-17T07:00:00Z"), dateOfBirth: DOB }, policy, NOW);
    expect(r.daysSinceLastDonation).toBe(90);
    expect(r.eligible).toBe(true);
  });
  it("uses business-day boundaries, not 24h periods", () => {
    // 23:30 Karachi on 2026-03-17 is still the 17th locally → 90 days → eligible
    const late = evaluateEligibility({ lastDonationAt: at("2026-03-17T18:30:00Z"), dateOfBirth: DOB }, policy, NOW);
    expect(late.eligible).toBe(true);
    // 00:30 Karachi on 2026-03-18 → 89 days → not eligible
    const early = evaluateEligibility({ lastDonationAt: at("2026-03-17T19:30:00Z"), dateOfBirth: DOB }, policy, NOW);
    expect(early.eligible).toBe(false);
  });
  it("respects a configurable interval", () => {
    const r = evaluateEligibility(
      { lastDonationAt: at("2026-05-01T07:00:00Z"), dateOfBirth: DOB },
      { ...policy, donationIntervalDays: 30 },
      NOW,
    );
    expect(r.eligible).toBe(true);
  });
  it("applies the age range", () => {
    expect(evaluateEligibility({ lastDonationAt: null, dateOfBirth: new Date(Date.UTC(2010, 0, 1)) }, policy, NOW).reasons).toEqual(["UNDER_AGE"]);
    expect(evaluateEligibility({ lastDonationAt: null, dateOfBirth: new Date(Date.UTC(1950, 0, 1)) }, policy, NOW).reasons).toEqual(["OVER_AGE"]);
  });
  it("DB bounds agree with the evaluator", () => {
    const b = eligibilityDbBounds(policy, NOW);
    expect(b.firstIneligibleDate).toBe("2026-03-18");
    expect(b.dobOnOrBefore.toISOString().slice(0, 10)).toBe("2008-06-15");
    expect(b.dobAfter.toISOString().slice(0, 10)).toBe("1960-06-15");
  });
});

describe("geo", () => {
  it("haversine distance Lahore → Islamabad is ~ 270 km", () => {
    const d = haversineKm({ latitude: 31.5204, longitude: 74.3587 }, { latitude: 33.6844, longitude: 73.0479 });
    expect(d).toBeGreaterThan(260);
    expect(d).toBeLessThan(280);
  });
  it("zero distance for identical points", () => {
    expect(haversineKm({ latitude: 10, longitude: 10 }, { latitude: 10, longitude: 10 })).toBe(0);
  });
  it("rounds public distances", () => {
    expect(publicDistanceKm(0.2)).toBe(0.5);
    expect(publicDistanceKm(3.4)).toBe(3);
  });
  it("validates coordinates", () => {
    expect(isValidCoordinates({ latitude: 91, longitude: 0 })).toBe(false);
    expect(isValidCoordinates({ latitude: NaN, longitude: 0 })).toBe(false);
    expect(isValidCoordinates({ latitude: 31.5, longitude: 74.3 })).toBe(true);
  });
  it("bounding box contains the radius", () => {
    const c = { latitude: 31.5, longitude: 74.3 };
    const box = boundingBox(c, 10);
    expect(box.maxLat - c.latitude).toBeGreaterThan(0.08);
  });
});

describe("phone & WhatsApp", () => {
  it("normalises international input", () => {
    expect(normalizePhone("+92 300 123-4567")).toBe("+923001234567");
    expect(normalizePhone("0092 (300) 1234567")).toBe("+923001234567");
  });
  it("never invents country codes", () => {
    expect(normalizePhone("03001234567")).toBeNull();
    expect(normalizePhone("3001234567")).toBeNull();
  });
  it("rejects garbage", () => {
    expect(normalizePhone("+92abc")).toBeNull();
    expect(normalizePhone("+0123456789")).toBeNull();
    expect(normalizePhone("+1234567")).toBeNull();
    expect(normalizePhone("")).toBeNull();
  });
  it("builds tel: and wa.me links with an encoded message", () => {
    expect(telHref("+923001234567")).toBe("tel:+923001234567");
    const msg = whatsappMessage("A+", "Gulberg, Lahore");
    const href = whatsappHref("+923001234567", msg)!;
    expect(href.startsWith("https://wa.me/923001234567?text=")).toBe(true);
    expect(decodeURIComponent(href.split("text=")[1])).toBe(msg);
    expect(href).not.toContain(" ");
    expect(whatsappHref("03001234567", msg)).toBeNull();
  });
  it("formats for display", () => {
    expect(formatPhoneForDisplay("+923001234567")).toBe("+92 300 1234567");
    expect(formatPhoneForDisplay("+12025550160")).toBe("+1 202 5550160");
    expect(formatPhoneForDisplay("+447911123456")).toBe("+44 791 1123456");
    expect(formatPhoneForDisplay("+5551234567")).toBe("+555 1234567"); // unknown code: not guessed
    expect(formatPhoneForDisplay("not-a-phone")).toBe("not-a-phone");
  });
});

describe("inventory rules", () => {
  const u = (bagId: string, exp: string, col = "2026-06-01") => ({ bagId, expiresAt: new Date(exp), collectedAt: new Date(col) });
  it("orders FEFO: earliest expiry, then collection, then bag", () => {
    const units = [u("C", "2026-07-10"), u("A", "2026-07-01"), u("B", "2026-07-01", "2026-05-30")];
    expect(units.sort(compareFefo).map((x) => x.bagId)).toEqual(["B", "A", "C"]);
  });
  it("never treats expired or non-available units as issuable", () => {
    const now = new Date("2026-06-15T07:00:00Z");
    const base = { collectedAt: new Date("2026-06-01"), expiresAt: new Date("2026-06-20") };
    expect(isIssuable({ ...base, status: "AVAILABLE" }, now, now)).toBe(true);
    expect(isIssuable({ ...base, status: "RESERVED" }, now, now)).toBe(false);
    expect(isIssuable({ ...base, status: "AVAILABLE", expiresAt: new Date("2026-06-15T06:59:59Z") }, now, now)).toBe(false);
    expect(isIssuable({ ...base, status: "AVAILABLE", collectedAt: new Date("2026-06-16") }, now, now)).toBe(false);
  });
  it("near-expiry window and stock levels", () => {
    const now = new Date("2026-06-15T00:00:00Z");
    expect(isNearExpiry(new Date("2026-06-20T00:00:00Z"), 7, now)).toBe(true);
    expect(isNearExpiry(new Date("2026-06-30T00:00:00Z"), 7, now)).toBe(false);
    expect(isNearExpiry(new Date("2026-06-14T00:00:00Z"), 7, now)).toBe(false);
    expect(stockLevel(0, 5)).toBe("OUT");
    expect(stockLevel(4, 5)).toBe("LOW");
    expect(stockLevel(5, 5)).toBe("OK");
  });
  it("validates expiry against shelf life", () => {
    expect(validateExpiry("2026-06-01", "2026-05-31", 35, daysBetweenBusinessDates)).toMatch(/before/);
    expect(validateExpiry("2026-06-01", "2026-06-01", 35, daysBetweenBusinessDates)).toMatch(/after/);
    expect(validateExpiry("2026-06-01", "2026-07-15", 35, daysBetweenBusinessDates)).toMatch(/shelf life/);
    expect(validateExpiry("2026-06-01", "2026-07-06", 35, daysBetweenBusinessDates)).toBeNull();
  });
});

describe("text & CSV", () => {
  it("normalises search keys", () => {
    expect(searchKey("  Gulberg   III ")).toBe("gulberg iii");
  });
  it("escapes CSV and neutralises formulas", () => {
    expect(csvCell('a,"b"')).toBe('"a,""b"""');
    expect(csvCell("=SUM(A1)")).toBe("'=SUM(A1)");
    expect(csvCell(5)).toBe("5");
    expect(csvCell(null)).toBe("");
    const csv = toCsv([["Group", "Units"], ["A+", 3]]);
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv).toContain("Group,Units\r\nA+,3\r\n");
  });
});
