import "server-only";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "../db";
import { AppError, fieldErrorsFrom } from "../errors";
import { consumeRateLimit, RATE_LIMITS } from "../rate-limit";
import { eligibleWhere } from "./donors";
import { eligibilityPolicy, getSettings } from "./settings";
import { BLOOD_GROUPS, bloodGroupLabel, type BloodGroup } from "@/lib/domain/blood";
import { compatibleDonorGroups, matchTypeFor, type MatchType } from "@/lib/domain/compatibility";
import { evaluateEligibility } from "@/lib/domain/eligibility";
import { boundingBox, haversineKm, isValidCoordinates, publicDistanceKm, type Coordinates } from "@/lib/domain/geo";
import { formatPhoneForDisplay, telHref, whatsappHref, whatsappMessage } from "@/lib/domain/phone";
import { searchKey } from "@/lib/domain/text";
import { emptyToUndefined } from "@/lib/validation/common";

/**
 * Public search input. Coordinates are the VISITOR's own location (browser geolocation,
 * only after an explicit click); they are used for this request only and never stored or logged.
 */
export const publicSearchSchema = z
  .object({
    bloodGroup: z.enum(BLOOD_GROUPS as [BloodGroup, ...BloodGroup[]], { error: "Choose the blood group the patient needs." }),
    city: z.string().trim().max(80, "City is too long.").optional().transform((v) => v || undefined),
    area: z.string().trim().max(80, "Area is too long.").optional().transform((v) => v || undefined),
    latitude: z.preprocess(emptyToUndefined, z.coerce.number().min(-90).max(90).optional()),
    longitude: z.preprocess(emptyToUndefined, z.coerce.number().min(-180).max(180).optional()),
  })
  .superRefine((v, ctx) => {
    const hasCoords = v.latitude !== undefined && v.longitude !== undefined;
    if (!v.city && !hasCoords) {
      ctx.addIssue({ code: "custom", path: ["city"], message: "Enter a city, or use your current location." });
    }
  });

export type PublicSearchInput = z.infer<typeof publicSearchSchema>;

/**
 * The ONLY donor shape that leaves the server for public visitors. Deliberately excludes
 * internal IDs, address, coordinates, DOB, e-mail, medical notes and donation history.
 */
export type PublicDonor = {
  displayName: string;
  bloodGroup: BloodGroup;
  bloodGroupLabel: string;
  matchType: MatchType;
  city: string;
  area: string;
  /** Rounded public distance in km, or null when it could not be calculated (never invented). */
  distanceKm: number | null;
  available: true;
  eligible: true;
  phoneDisplay: string;
  telHref: string;
  whatsappHref: string | null;
};

export type PublicSearchResult = {
  requested: BloodGroup;
  requestedLabel: string;
  compatibleGroups: { group: BloodGroup; label: string; matchType: MatchType }[];
  donors: PublicDonor[];
  limit: number;
  /** True when more matching donors exist than the result limit allows to show. */
  truncated: boolean;
  usedLocation: boolean;
  radiusKm: number;
};

/** Location tiers, best first (applied after exact/compatible grouping). */
const TIER = { NEAR: 0, SAME_AREA: 1, SAME_CITY: 2, OUTSIDE: 9 } as const;

const CANDIDATE_CAP = 1000;

/**
 * Core matching — no rate limiting here (see `publicDonorSearch`). Mandatory filters run in SQL:
 * consent given, available, not archived, red-cell compatible group, currently eligible
 * (interval + age, re-checked in code), and in the searched city or within the search radius.
 *
 * Ranking: exact match → compatible; then nearest (coordinates on both sides, within radius)
 * → same area → same city (other areas of the searched city); then distance, compatibility preference, name.
 */
export async function findPublicDonors(input: PublicSearchInput, now = new Date()): Promise<PublicSearchResult> {
  const settings = await getSettings();
  const policy = eligibilityPolicy(settings);
  const groups = compatibleDonorGroups(input.bloodGroup);
  const cityKey = input.city ? searchKey(input.city) : undefined;
  const areaKey = input.area ? searchKey(input.area) : undefined;
  const origin: Coordinates | null =
    input.latitude !== undefined && input.longitude !== undefined && isValidCoordinates({ latitude: input.latitude, longitude: input.longitude })
      ? { latitude: input.latitude, longitude: input.longitude }
      : null;
  const radiusKm = settings.publicSearchRadiusKm;

  const location: Prisma.DonorWhereInput[] = [];
  if (cityKey) location.push({ cityKey });
  if (origin) {
    const b = boundingBox(origin, radiusKm);
    location.push({ latitude: { gte: b.minLat, lte: b.maxLat }, longitude: { gte: b.minLon, lte: b.maxLon } });
  }

  const rows = await db.donor.findMany({
    where: {
      AND: [
        { publicConsent: true, isAvailable: true, archivedAt: null, bloodGroup: { in: groups } },
        eligibleWhere(settings, now),
        { OR: location },
      ],
    },
    select: {
      fullName: true,
      publicDisplayName: true,
      bloodGroup: true,
      city: true,
      cityKey: true,
      area: true,
      areaKey: true,
      phone: true,
      whatsapp: true,
      latitude: true,
      longitude: true,
      lastDonationAt: true,
      dateOfBirth: true,
    },
    take: CANDIDATE_CAP,
  });

  const ranked = rows
    .filter((d) => evaluateEligibility(d, policy, now).eligible)
    .map((d) => {
      const matchType = matchTypeFor(input.bloodGroup, d.bloodGroup)!;
      const km = origin && d.latitude !== null && d.longitude !== null ? haversineKm(origin, { latitude: d.latitude, longitude: d.longitude }) : null;
      const sameCity = !!cityKey && d.cityKey === cityKey;
      const sameArea = !!areaKey && (d.areaKey === areaKey || d.areaKey.includes(areaKey) || areaKey.includes(d.areaKey)) && (sameCity || !cityKey);
      const tier = km !== null && km <= radiusKm ? TIER.NEAR : sameArea ? TIER.SAME_AREA : sameCity ? TIER.SAME_CITY : TIER.OUTSIDE;
      return { d, matchType, km, tier };
    })
    // Bounding-box corners beyond the radius in another city are not "nearby".
    .filter((r) => r.tier !== TIER.OUTSIDE)
    .sort(
      (a, b) =>
        (a.matchType === "EXACT" ? 0 : 1) - (b.matchType === "EXACT" ? 0 : 1) ||
        a.tier - b.tier ||
        (a.km ?? Infinity) - (b.km ?? Infinity) ||
        groups.indexOf(a.d.bloodGroup) - groups.indexOf(b.d.bloodGroup) ||
        (a.d.publicDisplayName ?? a.d.fullName).localeCompare(b.d.publicDisplayName ?? b.d.fullName),
    );

  const limit = settings.publicResultLimit;
  const requestedLabel = bloodGroupLabel(input.bloodGroup);
  const place = [input.area, input.city].filter(Boolean).join(", ");

  const donors: PublicDonor[] = ranked.slice(0, limit).map(({ d, matchType, km }) => {
    const message = whatsappMessage(requestedLabel, place || d.city);
    return {
      displayName: d.publicDisplayName?.trim() || d.fullName,
      bloodGroup: d.bloodGroup,
      bloodGroupLabel: bloodGroupLabel(d.bloodGroup),
      matchType,
      city: d.city,
      area: d.area,
      distanceKm: km === null ? null : publicDistanceKm(km),
      available: true,
      eligible: true,
      phoneDisplay: formatPhoneForDisplay(d.phone),
      telHref: telHref(d.phone) ?? "",
      whatsappHref: d.whatsapp ? whatsappHref(d.whatsapp, message) : null,
    };
  });

  return {
    requested: input.bloodGroup,
    requestedLabel,
    compatibleGroups: groups.map((g) => ({ group: g, label: bloodGroupLabel(g), matchType: g === input.bloodGroup ? "EXACT" : "COMPATIBLE" })),
    donors: donors.filter((d) => d.telHref),
    limit,
    truncated: ranked.length > limit,
    usedLocation: !!origin,
    radiusKm,
  };
}

/** Rate-limited public entry point (per client identifier: sustained + burst windows). */
export async function publicDonorSearch(clientId: string, raw: unknown, now = new Date()): Promise<PublicSearchResult> {
  const [sustained, burst] = [
    await consumeRateLimit(RATE_LIMITS.publicSearch, clientId, now),
    await consumeRateLimit(RATE_LIMITS.publicSearchBurst, clientId, now),
  ];
  if (!sustained.allowed || !burst.allowed) {
    const wait = Math.max(sustained.retryAfterSeconds, burst.retryAfterSeconds);
    throw new AppError(
      "RATE_LIMITED",
      wait > 90 ? `Too many searches. Please wait about ${Math.ceil(wait / 60)} minutes and try again.` : `Too many searches. Please wait ${wait} seconds and try again.`,
    );
  }
  const parsed = publicSearchSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError("VALIDATION", "Please check the search details.", fieldErrorsFrom(parsed.error));
  }
  return findPublicDonors(parsed.data, now);
}

/** City suggestions for the public form: only cities of currently listable (consenting, active) donors. */
export async function publicCities(): Promise<string[]> {
  const rows = await db.donor.findMany({
    where: { publicConsent: true, isAvailable: true, archivedAt: null },
    distinct: ["cityKey"],
    select: { city: true },
    orderBy: { cityKey: "asc" },
    take: 100,
  });
  return rows.map((r) => r.city);
}
