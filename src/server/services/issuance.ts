import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { acquireWriteLock, db, WRITE_TX_OPTIONS } from "../db";
import { writeAudit, type Actor } from "../audit";
import { AppError, isUniqueError, parseOrThrow } from "../errors";
import { assertAdmin } from "../auth/dal";
import { makeReference } from "../references";
import { getSettings } from "./settings";
import { expireDueUnitsTx } from "./inventory";
import { issuanceSchema, reversalSchema } from "@/lib/validation/issuance";
import { businessDate, businessDayRange, daysBetweenBusinessDates, todayBusinessDate, transactionInstant } from "@/lib/domain/dates";
import { bloodGroupLabel, COMPONENTS, COMPONENT_SHORT_LABEL, parseBloodGroup, type BloodComponent } from "@/lib/domain/blood";

export const ISSUANCE_PAGE_SIZE = 20;
const MAX_BACKDATE_DAYS = 30;

export type IssueResult = { issuanceId: string; reference: string; duplicate: boolean; bagIds: string[] };

/**
 * Issues blood using First-Expiry-First-Out allocation, inside one transaction:
 *  1. expire anything past its expiry;
 *  2. select AVAILABLE units of the exact group + component that were collected by the issue time and
 *     are not expired (now or at the issue time), ordered by earliest expiry;
 *  3. reject if fewer than requested are available;
 *  4. claim each unit with a compare-and-set update (AVAILABLE → USED) plus a UNIQUE active-allocation
 *     row, so two concurrent requests can never allocate the same bag;
 *  5. write ISSUED ledger events and the audit record.
 * Compatibility substitution is intentionally NOT performed — the exact group and component are required.
 */
export async function issueBlood(actor: Actor, raw: unknown, now = new Date()): Promise<IssueResult> {
  const input = parseOrThrow(issuanceSchema, raw);
  const existing = await db.bloodIssuance.findUnique({
    where: { submissionKey: input.submissionKey },
    select: { id: true, reference: true, allocations: { select: { unit: { select: { bagId: true } } } } },
  });
  if (existing) return { issuanceId: existing.id, reference: existing.reference, duplicate: true, bagIds: existing.allocations.map((a) => a.unit.bagId) };

  const settings = await getSettings();
  const tz = settings.timezone;
  const today = todayBusinessDate(tz, now);
  if (input.issueDate > today) throw new AppError("VALIDATION", "Issue date cannot be in the future.", { issueDate: ["Cannot be in the future."] });
  if (daysBetweenBusinessDates(input.issueDate, today) > MAX_BACKDATE_DAYS) {
    throw new AppError("VALIDATION", `Issue date cannot be more than ${MAX_BACKDATE_DAYS} days ago.`, { issueDate: [`At most ${MAX_BACKDATE_DAYS} days ago.`] });
  }
  const issuedAt = transactionInstant(input.issueDate, tz, now);
  const notExpiredAfter = issuedAt > now ? issuedAt : now;

  try {
    return await db.$transaction(async (tx) => {
      await acquireWriteLock(tx);
      await expireDueUnitsTx(tx, now);
      const candidates = await tx.inventoryUnit.findMany({
        where: {
          status: "AVAILABLE",
          bloodGroup: input.bloodGroup,
          component: input.component,
          expiresAt: { gt: notExpiredAfter },
          collectedAt: { lte: issuedAt },
        },
        orderBy: [{ expiresAt: "asc" }, { collectedAt: "asc" }, { bagId: "asc" }],
        take: input.units,
        select: { id: true, bagId: true, bloodGroup: true, component: true },
      });
      if (candidates.length < input.units) {
        throw new AppError(
          "INSUFFICIENT_STOCK",
          `Only ${candidates.length} unit(s) of ${bloodGroupLabel(input.bloodGroup)} ${COMPONENT_SHORT_LABEL[input.component]} are available, but ${input.units} were requested. No units were issued.`,
          { units: [`Only ${candidates.length} available.`] },
        );
      }

      const reference = makeReference("ISS", businessDate(issuedAt, tz));
      const issuance = await tx.bloodIssuance.create({
        data: {
          reference,
          patientName: input.patientName,
          hospital: input.hospital,
          bloodGroup: input.bloodGroup,
          component: input.component,
          unitsRequested: input.units,
          issuedAt,
          purpose: input.purpose,
          externalReference: input.externalReference ?? null,
          notes: input.notes ?? null,
          submissionKey: input.submissionKey,
          issuedById: actor.id,
        },
      });
      for (const unit of candidates) {
        const claimed = await tx.inventoryUnit.updateMany({
          where: { id: unit.id, status: "AVAILABLE" },
          data: { status: "USED", statusChangedAt: now, statusNote: `Issued (${reference})` },
        });
        if (claimed.count !== 1) throw new AppError("CONFLICT", "Another issuance claimed one of these units at the same moment. Please try again.");
        await tx.issuanceAllocation.create({ data: { issuanceId: issuance.id, unitId: unit.id, activeUnitId: unit.id } });
        await tx.inventoryEvent.create({
          data: { unitId: unit.id, type: "ISSUED", stockDelta: -1, bloodGroup: unit.bloodGroup, component: unit.component, effectiveAt: issuedAt, actorId: actor.id, issuanceId: issuance.id },
        });
      }
      await writeAudit(tx, actor, {
        action: "issuance.issue",
        entityType: "BloodIssuance",
        entityId: issuance.id,
        // Patient details are deliberately not copied into the audit log (data minimisation).
        summary: `Issued ${input.units} unit(s) of ${bloodGroupLabel(input.bloodGroup)} ${COMPONENT_SHORT_LABEL[input.component]} (${reference})`,
        metadata: { bagIds: candidates.map((c) => c.bagId) },
      });
      return { issuanceId: issuance.id, reference, duplicate: false, bagIds: candidates.map((c) => c.bagId) };
    }, WRITE_TX_OPTIONS);
  } catch (e) {
    if (isUniqueError(e)) {
      const again = await db.bloodIssuance.findUnique({
        where: { submissionKey: input.submissionKey },
        select: { id: true, reference: true, allocations: { select: { unit: { select: { bagId: true } } } } },
      });
      if (again) return { issuanceId: again.id, reference: again.reference, duplicate: true, bagIds: again.allocations.map((a) => a.unit.bagId) };
      throw new AppError("CONFLICT", "Another issuance claimed one of these units at the same moment. Please try again.");
    }
    throw e;
  }
}

/**
 * Authorised reversal (administrators only). The issuance and its allocations are preserved; the
 * allocations are released, and each unit is either returned to stock (only if still in date) or
 * discarded. Historical records are never deleted.
 */
export async function reverseIssuance(actor: Actor, issuanceId: string, raw: unknown, now = new Date()) {
  assertAdmin(actor);
  const { reason, disposition } = parseOrThrow(reversalSchema, raw);
  return db.$transaction(async (tx) => {
    await acquireWriteLock(tx);
    const iss = await tx.bloodIssuance.findUnique({ where: { id: issuanceId }, include: { allocations: { where: { releasedAt: null }, include: { unit: true } } } });
    if (!iss) throw new AppError("NOT_FOUND", "Issuance not found.");
    if (iss.status === "REVERSED") throw new AppError("CONFLICT", "This issuance has already been reversed.");
    const upd = await tx.bloodIssuance.updateMany({
      where: { id: iss.id, status: "ISSUED" },
      data: { status: "REVERSED", reversedAt: now, reversedById: actor.id, reversalReason: reason },
    });
    if (upd.count !== 1) throw new AppError("CONFLICT", "This issuance was changed by someone else. Refresh and try again.");

    let returned = 0;
    let discarded = 0;
    for (const a of iss.allocations) {
      await tx.issuanceAllocation.update({ where: { id: a.id }, data: { activeUnitId: null, releasedAt: now } });
      const u = a.unit;
      const canReturn = disposition === "RETURN" && u.expiresAt > now;
      const res = await tx.inventoryUnit.updateMany({
        where: { id: u.id, status: "USED" },
        data: canReturn
          ? { status: "AVAILABLE", statusChangedAt: now, statusNote: `Returned to stock (reversal of ${iss.reference})` }
          : { status: "DISCARDED", statusChangedAt: now, statusNote: `Discarded after reversal of ${iss.reference}` },
      });
      if (res.count !== 1) throw new AppError("CONFLICT", `Unit ${u.bagId} is no longer in the issued state.`);
      await tx.inventoryEvent.create({
        data: {
          unitId: u.id,
          type: canReturn ? "RETURNED" : "DISCARDED",
          stockDelta: canReturn ? 1 : 0, // a USED unit is already out of stock
          bloodGroup: u.bloodGroup,
          component: u.component,
          effectiveAt: now,
          actorId: actor.id,
          issuanceId: iss.id,
          note: `Reversal: ${reason}`.slice(0, 300),
        },
      });
      if (canReturn) returned++;
      else discarded++;
    }
    await writeAudit(tx, actor, {
      action: "issuance.reverse",
      entityType: "BloodIssuance",
      entityId: iss.id,
      summary: `Reversed ${iss.reference}: ${returned} returned to stock, ${discarded} discarded. Reason: ${reason}`,
    });
    return { returned, discarded };
  }, WRITE_TX_OPTIONS);
}

export type IssuanceFilters = { q?: string; bloodGroup?: string; component?: string; status?: string; from?: string; to?: string; page?: number };

export async function listIssuances(f: IssuanceFilters) {
  const settings = await getSettings();
  const page = f.page && f.page > 0 ? f.page : 1;
  const and: Prisma.BloodIssuanceWhereInput[] = [];
  const q = f.q?.trim().slice(0, 100);
  if (q) and.push({ OR: [{ reference: { contains: q.toUpperCase() } }, { patientName: { contains: q } }, { hospital: { contains: q } }, { externalReference: { contains: q } }] });
  const g = parseBloodGroup(f.bloodGroup);
  if (g) and.push({ bloodGroup: g });
  if (f.component && (COMPONENTS as readonly string[]).includes(f.component)) and.push({ component: f.component as BloodComponent });
  if (f.status === "ISSUED" || f.status === "REVERSED") and.push({ status: f.status });
  try {
    if (f.from) and.push({ issuedAt: { gte: businessDayRange(f.from, settings.timezone).start } });
    if (f.to) and.push({ issuedAt: { lt: businessDayRange(f.to, settings.timezone).end } });
  } catch {
    // ignore invalid dates
  }
  const where: Prisma.BloodIssuanceWhereInput = { AND: and };
  const [total, rows] = await Promise.all([
    db.bloodIssuance.count({ where }),
    db.bloodIssuance.findMany({
      where,
      orderBy: [{ issuedAt: "desc" }, { createdAt: "desc" }],
      skip: (page - 1) * ISSUANCE_PAGE_SIZE,
      take: ISSUANCE_PAGE_SIZE,
      include: { issuedBy: { select: { name: true } }, _count: { select: { allocations: true } } },
    }),
  ]);
  return { settings, total, rows, page, pageSize: ISSUANCE_PAGE_SIZE };
}

export async function getIssuance(id: string) {
  return db.bloodIssuance.findUnique({
    where: { id },
    include: {
      issuedBy: { select: { name: true, email: true } },
      reversedBy: { select: { name: true } },
      allocations: { include: { unit: { select: { id: true, bagId: true, expiresAt: true, collectedAt: true, status: true, volumeMl: true } } }, orderBy: { createdAt: "asc" } },
    },
  });
}

/** Issuable unit counts per group × component (for the issuance form). */
export async function issuableMatrix(now = new Date()) {
  const rows = await db.inventoryUnit.groupBy({
    by: ["bloodGroup", "component"],
    where: { status: "AVAILABLE", expiresAt: { gt: now } },
    _count: { _all: true },
  });
  return rows.map((r) => ({ bloodGroup: r.bloodGroup, component: r.component, count: r._count._all }));
}
