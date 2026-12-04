import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "../db";
import { writeAudit, type Actor } from "../audit";
import { AppError, parseOrThrow } from "../errors";
import { assertAdmin } from "../auth/dal";
import { eligibilityPolicy, getSettings, type AppSettings } from "./settings";
import { donorSchema, type DonorInput } from "@/lib/validation/donor";
import { dateOnlyToUtc, businessDayRange } from "@/lib/domain/dates";
import { eligibilityDbBounds, evaluateEligibility, type Eligibility } from "@/lib/domain/eligibility";
import { searchKey } from "@/lib/domain/text";
import { bloodGroupLabel, parseBloodGroup, type BloodGroup } from "@/lib/domain/blood";

export const DONOR_PAGE_SIZE = 20;

export type DonorListFilters = {
  q?: string;
  bloodGroup?: string;
  city?: string;
  availability?: "available" | "unavailable";
  eligibility?: "eligible" | "ineligible";
  consent?: "yes" | "no";
  archived?: "only" | "include";
  sort?: "name" | "recent" | "lastDonation";
  page?: number;
};

/** Prisma filter equivalent to "currently eligible" (pre-filter; callers re-check in JS where it matters). */
export function eligibleWhere(settings: AppSettings, now = new Date()): Prisma.DonorWhereInput {
  const b = eligibilityDbBounds(eligibilityPolicy(settings), now);
  const cutoff = businessDayRange(b.firstIneligibleDate, settings.timezone).start;
  return {
    AND: [
      { OR: [{ lastDonationAt: null }, { lastDonationAt: { lt: cutoff } }] },
      { dateOfBirth: { lte: b.dobOnOrBefore, gt: b.dobAfter } },
    ],
  };
}

export async function listDonors(filters: DonorListFilters) {
  const settings = await getSettings();
  const page = filters.page && filters.page > 0 ? filters.page : 1;
  const and: Prisma.DonorWhereInput[] = [];

  if (filters.archived === "only") and.push({ archivedAt: { not: null } });
  else if (filters.archived !== "include") and.push({ archivedAt: null });

  const q = filters.q?.trim().slice(0, 100);
  if (q) {
    const key = searchKey(q);
    const digits = q.replace(/[^\d]/g, "");
    and.push({
      OR: [
        { fullName: { contains: q } },
        { cityKey: { contains: key } },
        { areaKey: { contains: key } },
        ...(digits.length >= 4 ? [{ phone: { contains: digits } }, { whatsapp: { contains: digits } }] : []),
      ],
    });
  }
  const group = parseBloodGroup(filters.bloodGroup);
  if (group) and.push({ bloodGroup: group });
  if (filters.city?.trim()) and.push({ cityKey: searchKey(filters.city) });
  if (filters.availability) and.push({ isAvailable: filters.availability === "available" });
  if (filters.consent) and.push({ publicConsent: filters.consent === "yes" });
  if (filters.eligibility === "eligible") and.push(eligibleWhere(settings));
  if (filters.eligibility === "ineligible") and.push({ NOT: eligibleWhere(settings) });

  const where: Prisma.DonorWhereInput = { AND: and };
  const orderBy: Prisma.DonorOrderByWithRelationInput[] =
    filters.sort === "recent"
      ? [{ createdAt: "desc" }]
      : filters.sort === "lastDonation"
        ? [{ lastDonationAt: { sort: "desc", nulls: "last" } }, { fullName: "asc" }]
        : [{ fullName: "asc" }, { id: "asc" }];

  const [total, rows] = await Promise.all([
    db.donor.count({ where }),
    db.donor.findMany({
      where,
      orderBy,
      skip: (page - 1) * DONOR_PAGE_SIZE,
      take: DONOR_PAGE_SIZE,
      select: {
        id: true,
        fullName: true,
        bloodGroup: true,
        phone: true,
        city: true,
        area: true,
        dateOfBirth: true,
        lastDonationAt: true,
        isAvailable: true,
        publicConsent: true,
        archivedAt: true,
        _count: { select: { donations: { where: { status: "COMPLETED" } } } },
      },
    }),
  ]);
  const policy = eligibilityPolicy(settings);
  return {
    settings,
    total,
    page,
    pageSize: DONOR_PAGE_SIZE,
    rows: rows.map((r) => ({ ...r, totalDonations: r._count.donations, eligibility: evaluateEligibility(r, policy) })),
  };
}

export async function getDonor(id: string) {
  const settings = await getSettings();
  const donor = await db.donor.findUnique({
    where: { id },
    include: {
      createdBy: { select: { name: true } },
      donations: {
        orderBy: { donatedAt: "desc" },
        include: { units: { select: { id: true, bagId: true, component: true, status: true }, orderBy: { bagId: "asc" } } },
      },
    },
  });
  if (!donor) return null;
  const eligibility: Eligibility = evaluateEligibility(donor, eligibilityPolicy(settings));
  const totalDonations = donor.donations.filter((d) => d.status === "COMPLETED").length;
  return { donor, eligibility, totalDonations, settings };
}

export async function donorCities(): Promise<string[]> {
  const rows = await db.donor.findMany({ where: { archivedAt: null }, distinct: ["cityKey"], select: { city: true }, orderBy: { cityKey: "asc" }, take: 200 });
  return rows.map((r) => r.city);
}

function toData(input: DonorInput) {
  return {
    fullName: input.fullName,
    publicDisplayName: input.publicDisplayName ?? null,
    bloodGroup: input.bloodGroup,
    gender: input.gender ?? null,
    dateOfBirth: dateOnlyToUtc(input.dateOfBirth),
    phone: input.phone,
    whatsapp: input.whatsapp ?? null,
    email: input.email ?? null,
    city: input.city,
    cityKey: searchKey(input.city),
    area: input.area,
    areaKey: searchKey(input.area),
    address: input.address ?? null,
    latitude: input.latitude ?? null,
    longitude: input.longitude ?? null,
    medicalNotes: input.medicalNotes ?? null,
    isAvailable: input.isAvailable,
  };
}

export async function createDonor(actor: Actor, raw: unknown) {
  const input = parseOrThrow(donorSchema, raw);
  const now = new Date();
  return db.$transaction(async (tx) => {
    const donor = await tx.donor.create({
      data: {
        ...toData(input),
        publicConsent: input.publicConsent,
        consentGivenAt: input.publicConsent ? now : null,
        createdById: actor.id,
      },
    });
    await writeAudit(tx, actor, {
      action: "donor.create",
      entityType: "Donor",
      entityId: donor.id,
      summary: `Registered donor (${bloodGroupLabel(donor.bloodGroup)}, ${donor.city})`,
      metadata: { publicConsent: donor.publicConsent, isAvailable: donor.isAvailable },
    });
    if (input.publicConsent) {
      await writeAudit(tx, actor, { action: "donor.consent_granted", entityType: "Donor", entityId: donor.id, summary: "Public contact consent recorded at registration" });
    }
    return donor;
  });
}

export async function updateDonor(actor: Actor, id: string, raw: unknown) {
  const input = parseOrThrow(donorSchema, raw);
  const now = new Date();
  return db.$transaction(async (tx) => {
    const existing = await tx.donor.findUnique({ where: { id } });
    if (!existing) throw new AppError("NOT_FOUND", "Donor not found.");
    if (existing.archivedAt) throw new AppError("CONFLICT", "Archived donors cannot be edited. Restore the donor first.");

    // Authorised correction workflow for blood group changes.
    if (input.bloodGroup !== existing.bloodGroup) {
      if (actor.role !== "ADMIN") {
        throw new AppError("FORBIDDEN", "Only an administrator can correct a donor's blood group.", {
          bloodGroup: ["Blood group corrections require an administrator."],
        });
      }
      if (!input.bloodGroupCorrectionReason || input.bloodGroupCorrectionReason.length < 5) {
        throw new AppError("VALIDATION", "Explain why the blood group is being corrected.", {
          bloodGroupCorrectionReason: ["A reason (at least 5 characters) is required to correct the blood group."],
        });
      }
    }

    const consentChanged = input.publicConsent !== existing.publicConsent;
    const donor = await tx.donor.update({
      where: { id },
      data: {
        ...toData(input),
        publicConsent: input.publicConsent,
        ...(consentChanged && input.publicConsent ? { consentGivenAt: now, consentWithdrawnAt: null } : {}),
        ...(consentChanged && !input.publicConsent ? { consentWithdrawnAt: now } : {}),
      },
    });

    const changedFields = (Object.keys(toData(input)) as (keyof ReturnType<typeof toData>)[]).filter((k) => {
      const a = existing[k];
      const b = donor[k];
      return a instanceof Date && b instanceof Date ? a.getTime() !== b.getTime() : a !== b;
    });
    await writeAudit(tx, actor, {
      action: "donor.update",
      entityType: "Donor",
      entityId: id,
      // Field names only — never the values (they may contain personal or medical data).
      summary: changedFields.length ? `Updated donor fields: ${changedFields.join(", ")}` : "Saved donor (no field changes)",
      metadata: { fields: changedFields },
    });
    if (input.bloodGroup !== existing.bloodGroup) {
      await writeAudit(tx, actor, {
        action: "donor.blood_group_corrected",
        entityType: "Donor",
        entityId: id,
        summary: `Blood group corrected ${bloodGroupLabel(existing.bloodGroup)} → ${bloodGroupLabel(input.bloodGroup)}: ${input.bloodGroupCorrectionReason}`,
        metadata: { from: existing.bloodGroup, to: input.bloodGroup },
      });
    }
    if (consentChanged) {
      await writeAudit(tx, actor, {
        action: input.publicConsent ? "donor.consent_granted" : "donor.consent_withdrawn",
        entityType: "Donor",
        entityId: id,
        summary: input.publicConsent ? "Public contact consent granted" : "Public contact consent withdrawn",
      });
    }
    return donor;
  });
}

export async function setDonorAvailability(actor: Actor, id: string, available: boolean) {
  return db.$transaction(async (tx) => {
    const d = await tx.donor.findUnique({ where: { id }, select: { isAvailable: true, archivedAt: true } });
    if (!d) throw new AppError("NOT_FOUND", "Donor not found.");
    if (d.archivedAt) throw new AppError("CONFLICT", "Archived donors cannot be changed.");
    if (d.isAvailable === available) return;
    await tx.donor.update({ where: { id }, data: { isAvailable: available } });
    await writeAudit(tx, actor, {
      action: available ? "donor.available" : "donor.unavailable",
      entityType: "Donor",
      entityId: id,
      summary: available ? "Marked donor as available" : "Marked donor as unavailable",
    });
  });
}

/** Grants or withdraws public-contact consent. Withdrawal takes effect for every later search immediately. */
export async function setDonorConsent(actor: Actor, id: string, consent: boolean) {
  const now = new Date();
  return db.$transaction(async (tx) => {
    const d = await tx.donor.findUnique({ where: { id }, select: { publicConsent: true, archivedAt: true } });
    if (!d) throw new AppError("NOT_FOUND", "Donor not found.");
    if (d.archivedAt && consent) throw new AppError("CONFLICT", "Archived donors cannot be made public.");
    if (d.publicConsent === consent) return;
    await tx.donor.update({
      where: { id },
      data: consent ? { publicConsent: true, consentGivenAt: now, consentWithdrawnAt: null } : { publicConsent: false, consentWithdrawnAt: now },
    });
    await writeAudit(tx, actor, {
      action: consent ? "donor.consent_granted" : "donor.consent_withdrawn",
      entityType: "Donor",
      entityId: id,
      summary: consent ? "Public contact consent granted" : "Public contact consent withdrawn",
    });
  });
}

/**
 * Archives a donor (soft delete): removes them from all public matching and staff lists,
 * withdraws consent, and keeps donation/inventory history intact.
 */
export async function archiveDonor(actor: Actor, id: string, reason: string) {
  const r = reason.trim();
  if (r.length < 3) throw new AppError("VALIDATION", "Enter a reason for archiving.", { reason: ["A reason is required."] });
  const now = new Date();
  return db.$transaction(async (tx) => {
    const d = await tx.donor.findUnique({ where: { id } });
    if (!d) throw new AppError("NOT_FOUND", "Donor not found.");
    if (d.archivedAt) return;
    await tx.donor.update({
      where: { id },
      data: {
        archivedAt: now,
        isAvailable: false,
        publicConsent: false,
        consentWithdrawnAt: d.publicConsent ? now : d.consentWithdrawnAt,
      },
    });
    await writeAudit(tx, actor, { action: "donor.archive", entityType: "Donor", entityId: id, summary: `Archived donor: ${r.slice(0, 200)}` });
  });
}

export async function restoreDonor(actor: Actor, id: string) {
  assertAdmin(actor);
  return db.$transaction(async (tx) => {
    const d = await tx.donor.findUnique({ where: { id } });
    if (!d) throw new AppError("NOT_FOUND", "Donor not found.");
    if (!d.archivedAt) return;
    // Consent is NOT restored automatically — it must be given again explicitly.
    await tx.donor.update({ where: { id }, data: { archivedAt: null } });
    await writeAudit(tx, actor, { action: "donor.restore", entityType: "Donor", entityId: id, summary: "Restored archived donor (consent not restored)" });
  });
}

/**
 * Permanently deletes a donor — administrators only, and only when the donor has no
 * donation records (history must be preserved; archive such donors instead).
 */
export async function deleteDonor(actor: Actor, id: string) {
  assertAdmin(actor);
  return db.$transaction(async (tx) => {
    const d = await tx.donor.findUnique({ where: { id }, include: { _count: { select: { donations: true } } } });
    if (!d) throw new AppError("NOT_FOUND", "Donor not found.");
    if (d._count.donations > 0) {
      throw new AppError("CONFLICT", "This donor has donation records and cannot be deleted. Archive the donor instead to preserve history.");
    }
    await tx.donor.delete({ where: { id } });
    await writeAudit(tx, actor, {
      action: "donor.delete",
      entityType: "Donor",
      entityId: id,
      summary: `Permanently deleted donor without donation history (${bloodGroupLabel(d.bloodGroup as BloodGroup)})`,
    });
  });
}
