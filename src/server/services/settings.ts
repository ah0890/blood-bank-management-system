import "server-only";
import { z } from "zod";
import { db, type Tx } from "../db";
import { env } from "../env";
import { writeAudit, type Actor } from "../audit";
import { assertAdmin } from "../auth/dal";
import { parseOrThrow } from "../errors";
import { BLOOD_GROUPS, COMPONENTS, type BloodComponent, type BloodGroup } from "@/lib/domain/blood";
import { DEFAULT_COMPONENT_POLICIES, DEFAULT_LOW_STOCK_THRESHOLD } from "@/lib/domain/inventory";
import { isValidTimeZone } from "@/lib/domain/dates";
import type { EligibilityPolicy } from "@/lib/domain/eligibility";

export type AppSettings = {
  donationIntervalDays: number;
  nearExpiryDays: number;
  timezone: string;
  publicResultLimit: number;
  publicSearchRadiusKm: number;
  minDonorAge: number;
  maxDonorAge: number;
  updatedAt: Date;
  lowStock: Record<BloodGroup, number>;
  componentPolicies: Record<BloodComponent, { shelfLifeDays: number; defaultVolumeMl: number | null }>;
};

/** Ensures the singleton settings row and per-group / per-component defaults exist. */
async function ensureDefaults(client: typeof db | Tx) {
  await client.bloodBankSettings.upsert({
    where: { id: 1 },
    create: { id: 1, timezone: env().APP_TIMEZONE },
    update: {},
  });
  const [thresholds, policies] = await Promise.all([client.lowStockThreshold.findMany(), client.componentPolicy.findMany()]);
  const missingGroups = BLOOD_GROUPS.filter((g) => !thresholds.some((t) => t.bloodGroup === g));
  const missingComponents = COMPONENTS.filter((c) => !policies.some((p) => p.component === c));
  for (const g of missingGroups) {
    await client.lowStockThreshold.upsert({ where: { bloodGroup: g }, create: { bloodGroup: g, minUnits: DEFAULT_LOW_STOCK_THRESHOLD }, update: {} });
  }
  for (const c of missingComponents) {
    await client.componentPolicy.upsert({ where: { component: c }, create: { component: c, ...DEFAULT_COMPONENT_POLICIES[c] }, update: {} });
  }
}

export async function getSettings(client: typeof db | Tx = db): Promise<AppSettings> {
  let s = await client.bloodBankSettings.findUnique({ where: { id: 1 } });
  let thresholds = await client.lowStockThreshold.findMany();
  let policies = await client.componentPolicy.findMany();
  if (!s || thresholds.length < BLOOD_GROUPS.length || policies.length < COMPONENTS.length) {
    await ensureDefaults(client);
    s = await client.bloodBankSettings.findUniqueOrThrow({ where: { id: 1 } });
    thresholds = await client.lowStockThreshold.findMany();
    policies = await client.componentPolicy.findMany();
  }
  return {
    donationIntervalDays: s.donationIntervalDays,
    nearExpiryDays: s.nearExpiryDays,
    timezone: isValidTimeZone(s.timezone) ? s.timezone : env().APP_TIMEZONE,
    publicResultLimit: s.publicResultLimit,
    publicSearchRadiusKm: s.publicSearchRadiusKm,
    minDonorAge: s.minDonorAge,
    maxDonorAge: s.maxDonorAge,
    updatedAt: s.updatedAt,
    lowStock: Object.fromEntries(thresholds.map((t) => [t.bloodGroup, t.minUnits])) as Record<BloodGroup, number>,
    componentPolicies: Object.fromEntries(
      policies.map((p) => [p.component, { shelfLifeDays: p.shelfLifeDays, defaultVolumeMl: p.defaultVolumeMl }]),
    ) as AppSettings["componentPolicies"],
  };
}

export function eligibilityPolicy(s: AppSettings): EligibilityPolicy {
  return {
    donationIntervalDays: s.donationIntervalDays,
    minDonorAge: s.minDonorAge,
    maxDonorAge: s.maxDonorAge,
    timezone: s.timezone,
  };
}

const int = (min: number, max: number, label: string) =>
  z.coerce.number({ error: `${label} must be a number.` }).int(`${label} must be a whole number.`).min(min, `${label} must be at least ${min}.`).max(max, `${label} must be at most ${max}.`);

export const settingsSchema = z
  .object({
    donationIntervalDays: int(1, 365, "Donation interval"),
    nearExpiryDays: int(1, 60, "Near-expiry warning"),
    timezone: z.string().trim().refine(isValidTimeZone, "Enter a valid IANA timezone, e.g. Asia/Karachi."),
    publicResultLimit: int(1, 50, "Public result limit"),
    publicSearchRadiusKm: int(1, 500, "Search radius"),
    minDonorAge: int(16, 30, "Minimum age"),
    maxDonorAge: int(40, 75, "Maximum age"),
    lowStock: z.record(z.enum(BLOOD_GROUPS as [BloodGroup, ...BloodGroup[]]), int(0, 1000, "Threshold")),
    shelfLife: z.record(z.enum(COMPONENTS as [BloodComponent, ...BloodComponent[]]), int(1, 3650, "Shelf life")),
  })
  .refine((v) => v.maxDonorAge > v.minDonorAge, { path: ["maxDonorAge"], message: "Maximum age must be above the minimum age." });

export type SettingsInput = z.input<typeof settingsSchema>;

export async function updateSettings(actor: Actor, input: unknown): Promise<AppSettings> {
  assertAdmin(actor);
  const data = parseOrThrow(settingsSchema, input);
  const before = await getSettings();
  await db.$transaction(async (tx) => {
    await tx.bloodBankSettings.update({
      where: { id: 1 },
      data: {
        donationIntervalDays: data.donationIntervalDays,
        nearExpiryDays: data.nearExpiryDays,
        timezone: data.timezone,
        publicResultLimit: data.publicResultLimit,
        publicSearchRadiusKm: data.publicSearchRadiusKm,
        minDonorAge: data.minDonorAge,
        maxDonorAge: data.maxDonorAge,
        updatedById: actor.id,
      },
    });
    for (const g of BLOOD_GROUPS) {
      const v = data.lowStock[g];
      if (v !== undefined) await tx.lowStockThreshold.update({ where: { bloodGroup: g }, data: { minUnits: v } });
    }
    for (const c of COMPONENTS) {
      const v = data.shelfLife[c];
      if (v !== undefined) await tx.componentPolicy.update({ where: { component: c }, data: { shelfLifeDays: v } });
    }
    const changed: Record<string, { from: unknown; to: unknown }> = {};
    for (const k of ["donationIntervalDays", "nearExpiryDays", "timezone", "publicResultLimit", "publicSearchRadiusKm", "minDonorAge", "maxDonorAge"] as const) {
      if (before[k] !== data[k]) changed[k] = { from: before[k], to: data[k] };
    }
    for (const g of BLOOD_GROUPS) if (data.lowStock[g] !== undefined && before.lowStock[g] !== data.lowStock[g]) changed[`lowStock.${g}`] = { from: before.lowStock[g], to: data.lowStock[g] };
    for (const c of COMPONENTS) if (data.shelfLife[c] !== undefined && before.componentPolicies[c].shelfLifeDays !== data.shelfLife[c]) changed[`shelfLife.${c}`] = { from: before.componentPolicies[c].shelfLifeDays, to: data.shelfLife[c] };
    await writeAudit(tx, actor, {
      action: "settings.update",
      entityType: "BloodBankSettings",
      entityId: "1",
      summary: Object.keys(changed).length ? `Updated settings: ${Object.keys(changed).join(", ")}` : "Saved settings (no changes)",
      metadata: changed,
    });
  });
  return getSettings();
}
