import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { acquireWriteLock, db, WRITE_TX_OPTIONS, type Tx } from "../db";
import { writeAudit, type Actor } from "../audit";
import { AppError, isUniqueError, parseOrThrow } from "../errors";
import { assertAdmin } from "../auth/dal";
import { makeReference } from "../references";
import { eligibilityPolicy, getSettings } from "./settings";
import { expireDueUnitsTx } from "./inventory";
import { donationSchema } from "@/lib/validation/donation";
import {
  businessDate,
  daysBetweenBusinessDates,
  expiryInstant,
  todayBusinessDate,
  transactionInstant,
  utcToDateOnly,
  businessDayRange,
} from "@/lib/domain/dates";
import { evaluateEligibility, ELIGIBILITY_REASON_LABEL } from "@/lib/domain/eligibility";
import { validateExpiry } from "@/lib/domain/inventory";
import { bloodGroupLabel, COMPONENT_SHORT_LABEL, IN_STOCK_STATUSES, parseBloodGroup } from "@/lib/domain/blood";

export const DONATION_PAGE_SIZE = 20;
const MAX_BACKDATE_DAYS = 365;

export type RecordDonationResult = { donationId: string; reference: string; duplicate: boolean };

/**
 * Records a donation atomically: donation + inventory units + COLLECTED ledger events + donor
 * last-donation projection + audit. Idempotent on `submissionKey`: re-submitting the same form
 * returns the original donation instead of creating a second one.
 */
export async function recordDonation(actor: Actor, raw: unknown, now = new Date()): Promise<RecordDonationResult> {
  const input = parseOrThrow(donationSchema, raw);

  const existing = await db.donation.findUnique({ where: { submissionKey: input.submissionKey }, select: { id: true, reference: true } });
  if (existing) return { donationId: existing.id, reference: existing.reference, duplicate: true };

  const settings = await getSettings();
  const tz = settings.timezone;
  const today = todayBusinessDate(tz, now);
  const fieldErrors: Record<string, string[]> = {};

  if (input.donationDate > today) fieldErrors.donationDate = ["Donation date cannot be in the future."];
  else if (daysBetweenBusinessDates(input.donationDate, today) > MAX_BACKDATE_DAYS) {
    fieldErrors.donationDate = [`Donation date cannot be more than ${MAX_BACKDATE_DAYS} days ago.`];
  }
  input.units.forEach((u, i) => {
    const policy = settings.componentPolicies[u.component];
    const err = validateExpiry(input.donationDate, u.expiryDate, policy.shelfLifeDays, daysBetweenBusinessDates);
    if (err) fieldErrors[`units.${i}.expiryDate`] = [err];
    else if (expiryInstant(u.expiryDate, tz) <= now) fieldErrors[`units.${i}.expiryDate`] = ["This expiry date has already passed — expired units cannot be added to stock."];
  });
  if (Object.keys(fieldErrors).length) throw new AppError("VALIDATION", "Please correct the highlighted fields.", fieldErrors);

  const donatedAt = transactionInstant(input.donationDate, tz, now);

  try {
    return await db.$transaction(async (tx) => {
      await acquireWriteLock(tx);
      const donor = await tx.donor.findUnique({ where: { id: input.donorId } });
      if (!donor) throw new AppError("NOT_FOUND", "Donor not found.");
      if (donor.archivedAt) throw new AppError("CONFLICT", "Archived donors cannot donate. Restore the donor first.");
      if (donor.bloodGroup !== input.bloodGroup) {
        throw new AppError(
          "VALIDATION",
          `The selected blood group does not match the donor's registered group (${bloodGroupLabel(donor.bloodGroup)}). Use the audited blood-group correction on the donor profile if the registration is wrong.`,
          { bloodGroup: ["Must match the donor's registered blood group."] },
        );
      }
      if (utcToDateOnly(donor.dateOfBirth) >= input.donationDate) {
        throw new AppError("VALIDATION", "Donation date must be after the donor's date of birth.", { donationDate: ["Invalid donation date."] });
      }
      // Eligibility as of the donation date (ignores later donations, which would be unusual backfills).
      const prior = await tx.donation.findFirst({
        where: { donorId: donor.id, status: "COMPLETED", donatedAt: { lt: businessDayRange(input.donationDate, tz).start } },
        orderBy: { donatedAt: "desc" },
        select: { donatedAt: true },
      });
      const elig = evaluateEligibility({ lastDonationAt: prior?.donatedAt ?? null, dateOfBirth: donor.dateOfBirth }, eligibilityPolicy(settings), donatedAt);
      if (!elig.eligible && !input.overrideEligibility) {
        throw new AppError(
          "VALIDATION",
          `This donor is not eligible under the application rules (${elig.reasons.map((r) => ELIGIBILITY_REASON_LABEL[r]).join(", ")}). Tick the override and give a reason only if a qualified clinician approved this donation.`,
          { overrideEligibility: ["Eligibility override required."] },
        );
      }

      const reference = makeReference("DON", businessDate(donatedAt, tz));
      const donation = await tx.donation.create({
        data: {
          reference,
          donorId: donor.id,
          bloodGroup: donor.bloodGroup,
          donatedAt,
          notes: input.notes ?? null,
          submissionKey: input.submissionKey,
          recordedById: actor.id,
        },
      });
      for (const u of input.units) {
        const unit = await tx.inventoryUnit.create({
          data: {
            bagId: makeReference("BAG", businessDate(donatedAt, tz), 7),
            donationId: donation.id,
            donorId: donor.id,
            bloodGroup: donor.bloodGroup,
            component: u.component,
            collectedAt: donatedAt,
            expiresAt: expiryInstant(u.expiryDate, tz),
            volumeMl: u.volumeMl ?? settings.componentPolicies[u.component].defaultVolumeMl,
            status: "AVAILABLE",
            statusChangedAt: now,
          },
        });
        await tx.inventoryEvent.create({
          data: { unitId: unit.id, type: "COLLECTED", stockDelta: 1, bloodGroup: unit.bloodGroup, component: unit.component, effectiveAt: donatedAt, actorId: actor.id },
        });
      }
      if (!donor.lastDonationAt || donor.lastDonationAt < donatedAt) {
        await tx.donor.update({ where: { id: donor.id }, data: { lastDonationAt: donatedAt } });
      }
      await writeAudit(tx, actor, {
        action: "donation.record",
        entityType: "Donation",
        entityId: donation.id,
        summary: `Recorded donation ${reference}: ${input.units.length} unit(s) of ${bloodGroupLabel(donor.bloodGroup)} (${input.units.map((u) => COMPONENT_SHORT_LABEL[u.component]).join(", ")})`,
        metadata: { donorId: donor.id, units: input.units.length },
      });
      if (!elig.eligible) {
        await writeAudit(tx, actor, {
          action: "donation.eligibility_override",
          entityType: "Donation",
          entityId: donation.id,
          summary: `Eligibility rule overridden (${elig.reasons.join(", ")}): ${input.overrideReason}`,
        });
      }
      return { donationId: donation.id, reference, duplicate: false };
    }, WRITE_TX_OPTIONS);
  } catch (e) {
    // Two concurrent submissions of the same form: the loser hits the unique submissionKey.
    if (isUniqueError(e)) {
      const again = await db.donation.findUnique({ where: { submissionKey: input.submissionKey }, select: { id: true, reference: true } });
      if (again) return { donationId: again.id, reference: again.reference, duplicate: true };
    }
    throw e;
  }
}

async function recomputeLastDonation(tx: Tx, donorId: string) {
  const last = await tx.donation.findFirst({ where: { donorId, status: "COMPLETED" }, orderBy: { donatedAt: "desc" }, select: { donatedAt: true } });
  await tx.donor.update({ where: { id: donorId }, data: { lastDonationAt: last?.donatedAt ?? null } });
}

/**
 * Voids a donation recorded in error (administrators only). Allowed only while none of its units
 * has been issued; in-stock units are discarded through the ledger, history is preserved.
 */
export async function voidDonation(actor: Actor, donationId: string, reason: string, now = new Date()) {
  assertAdmin(actor);
  const r = reason.trim();
  if (r.length < 5) throw new AppError("VALIDATION", "Enter a reason for voiding.", { reason: ["At least 5 characters."] });
  return db.$transaction(async (tx) => {
    await acquireWriteLock(tx);
    await expireDueUnitsTx(tx, now);
    const d = await tx.donation.findUnique({ where: { id: donationId }, include: { units: { include: { allocations: true } } } });
    if (!d) throw new AppError("NOT_FOUND", "Donation not found.");
    if (d.status === "VOIDED") throw new AppError("CONFLICT", "This donation is already voided.");
    if (d.units.some((u) => u.status === "USED" || u.allocations.length > 0)) {
      throw new AppError("CONFLICT", "Units from this donation have been issued, so it cannot be voided. Reverse the issuance first.");
    }
    for (const u of d.units) {
      if (u.status === "DISCARDED") continue;
      const wasInStock = (IN_STOCK_STATUSES as readonly string[]).includes(u.status);
      const upd = await tx.inventoryUnit.updateMany({ where: { id: u.id, status: u.status }, data: { status: "DISCARDED", statusChangedAt: now, statusNote: `Donation voided: ${r}` } });
      if (upd.count !== 1) throw new AppError("CONFLICT", "Inventory changed while voiding. Please try again.");
      await tx.inventoryEvent.create({
        data: { unitId: u.id, type: "DISCARDED", stockDelta: wasInStock ? -1 : 0, bloodGroup: u.bloodGroup, component: u.component, effectiveAt: now, actorId: actor.id, note: "Donation voided" },
      });
    }
    await tx.donation.update({ where: { id: d.id }, data: { status: "VOIDED", voidedAt: now, voidReason: r } });
    await recomputeLastDonation(tx, d.donorId);
    await writeAudit(tx, actor, { action: "donation.void", entityType: "Donation", entityId: d.id, summary: `Voided donation ${d.reference}: ${r}` });
  }, WRITE_TX_OPTIONS);
}

export type DonationFilters = { q?: string; bloodGroup?: string; from?: string; to?: string; page?: number };

export async function listDonations(f: DonationFilters) {
  const settings = await getSettings();
  const page = f.page && f.page > 0 ? f.page : 1;
  const and: Prisma.DonationWhereInput[] = [];
  const q = f.q?.trim().slice(0, 100);
  if (q) and.push({ OR: [{ reference: { contains: q.toUpperCase() } }, { donor: { fullName: { contains: q } } }] });
  const g = parseBloodGroup(f.bloodGroup);
  if (g) and.push({ bloodGroup: g });
  try {
    if (f.from) and.push({ donatedAt: { gte: businessDayRange(f.from, settings.timezone).start } });
    if (f.to) and.push({ donatedAt: { lt: businessDayRange(f.to, settings.timezone).end } });
  } catch {
    // invalid dates are ignored
  }
  const where: Prisma.DonationWhereInput = { AND: and };
  const [total, rows] = await Promise.all([
    db.donation.count({ where }),
    db.donation.findMany({
      where,
      orderBy: [{ donatedAt: "desc" }, { createdAt: "desc" }],
      skip: (page - 1) * DONATION_PAGE_SIZE,
      take: DONATION_PAGE_SIZE,
      include: { donor: { select: { id: true, fullName: true } }, _count: { select: { units: true } }, recordedBy: { select: { name: true } } },
    }),
  ]);
  return { settings, total, rows, page, pageSize: DONATION_PAGE_SIZE };
}

export async function getDonation(id: string) {
  return db.donation.findUnique({
    where: { id },
    include: {
      donor: { select: { id: true, fullName: true, bloodGroup: true } },
      recordedBy: { select: { name: true } },
      units: { orderBy: { bagId: "asc" } },
    },
  });
}
