import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { acquireWriteLock, db, WRITE_TX_OPTIONS, type Tx } from "../db";
import { writeAudit, type Actor } from "../audit";
import { AppError } from "../errors";
import { getSettings, type AppSettings } from "./settings";
import {
  BLOOD_GROUPS,
  COMPONENTS,
  IN_STOCK_STATUSES,
  parseBloodGroup,
  STATUS_LABEL,
  type BloodComponent,
  type BloodGroup,
  type InventoryStatus,
} from "@/lib/domain/blood";
import { stockLevel, type StockLevel } from "@/lib/domain/inventory";

export const UNIT_PAGE_SIZE = 25;

/**
 * Marks every in-stock unit whose expiry has passed as EXPIRED, writing an EXPIRED ledger event
 * effective at the unit's expiry instant (so historical reports stay correct no matter when the
 * sweep runs). Called before inventory reads, issuance, dashboards and reports. Idempotent.
 */
export async function expireDueUnits(now: Date = new Date()): Promise<number> {
  // Cheap pre-check outside a write transaction: most calls have nothing to expire.
  const due = await db.inventoryUnit.count({ where: { status: { in: [...IN_STOCK_STATUSES] }, expiresAt: { lte: now } } });
  if (due === 0) return 0;
  return db.$transaction(async (tx) => {
    await acquireWriteLock(tx);
    return expireDueUnitsTx(tx, now);
  }, WRITE_TX_OPTIONS);
}

export async function expireDueUnitsTx(tx: Tx, now: Date = new Date()): Promise<number> {
  const due = await tx.inventoryUnit.findMany({
    where: { status: { in: [...IN_STOCK_STATUSES] }, expiresAt: { lte: now } },
    select: { id: true, bloodGroup: true, component: true, expiresAt: true, status: true },
    take: 500,
  });
  let count = 0;
  for (const u of due) {
    // Conditional update: only transitions a unit that is still in stock (safe under concurrency).
    const r = await tx.inventoryUnit.updateMany({
      where: { id: u.id, status: u.status },
      data: { status: "EXPIRED", statusChangedAt: now, statusNote: "Expired automatically" },
    });
    if (r.count === 0) continue;
    await tx.inventoryEvent.create({
      data: { unitId: u.id, type: "EXPIRED", stockDelta: -1, bloodGroup: u.bloodGroup, component: u.component, effectiveAt: u.expiresAt, note: "Expiry date passed" },
    });
    count++;
  }
  if (count > 0) {
    await writeAudit(tx, null, {
      action: "inventory.auto_expire",
      entityType: "InventoryUnit",
      summary: `System marked ${count} unit(s) as expired`,
      metadata: { unitIds: due.slice(0, 50).map((u) => u.id) },
    });
  }
  return count;
}

export type GroupStock = {
  bloodGroup: BloodGroup;
  available: number;
  reserved: number;
  threshold: number;
  level: StockLevel;
  nearExpiry: number;
  byComponent: Record<BloodComponent, number>;
};

/** Live stock per blood group, derived from unit records (never from stored counters). */
export async function stockSummary(settings?: AppSettings, now: Date = new Date()): Promise<GroupStock[]> {
  const s = settings ?? (await getSettings());
  const nearLimit = new Date(now.getTime() + s.nearExpiryDays * 86_400_000);
  const [byStatus, near] = await Promise.all([
    db.inventoryUnit.groupBy({
      by: ["bloodGroup", "component", "status"],
      where: { status: { in: [...IN_STOCK_STATUSES] }, expiresAt: { gt: now } },
      _count: { _all: true },
    }),
    db.inventoryUnit.groupBy({
      by: ["bloodGroup"],
      where: { status: { in: [...IN_STOCK_STATUSES] }, expiresAt: { gt: now, lte: nearLimit } },
      _count: { _all: true },
    }),
  ]);
  return BLOOD_GROUPS.map((g) => {
    const rows = byStatus.filter((r) => r.bloodGroup === g);
    const available = rows.filter((r) => r.status === "AVAILABLE").reduce((a, r) => a + r._count._all, 0);
    const reserved = rows.filter((r) => r.status === "RESERVED").reduce((a, r) => a + r._count._all, 0);
    const byComponent = Object.fromEntries(
      COMPONENTS.map((c) => [c, rows.filter((r) => r.component === c && r.status === "AVAILABLE").reduce((a, r) => a + r._count._all, 0)]),
    ) as Record<BloodComponent, number>;
    const threshold = s.lowStock[g] ?? 0;
    return {
      bloodGroup: g,
      available,
      reserved,
      threshold,
      level: stockLevel(available, threshold),
      nearExpiry: near.find((n) => n.bloodGroup === g)?._count._all ?? 0,
      byComponent,
    };
  });
}

export async function nearExpiryUnits(settings: AppSettings, now: Date = new Date(), take = 50) {
  const nearLimit = new Date(now.getTime() + settings.nearExpiryDays * 86_400_000);
  return db.inventoryUnit.findMany({
    where: { status: { in: [...IN_STOCK_STATUSES] }, expiresAt: { gt: now, lte: nearLimit } },
    orderBy: [{ expiresAt: "asc" }, { bagId: "asc" }],
    select: { id: true, bagId: true, bloodGroup: true, component: true, expiresAt: true, status: true },
    take,
  });
}

/** Expired units still physically held (awaiting disposal). */
export async function expiredAwaitingDisposal(take = 50) {
  const [total, rows] = await Promise.all([
    db.inventoryUnit.count({ where: { status: "EXPIRED" } }),
    db.inventoryUnit.findMany({
      where: { status: "EXPIRED" },
      orderBy: [{ expiresAt: "asc" }],
      select: { id: true, bagId: true, bloodGroup: true, component: true, expiresAt: true },
      take,
    }),
  ]);
  return { total, rows };
}

export type UnitFilters = {
  q?: string;
  bloodGroup?: string;
  component?: string;
  status?: string;
  page?: number;
};

export async function listUnits(f: UnitFilters) {
  const page = f.page && f.page > 0 ? f.page : 1;
  const and: Prisma.InventoryUnitWhereInput[] = [];
  const q = f.q?.trim().toUpperCase().slice(0, 40);
  if (q) and.push({ OR: [{ bagId: { contains: q } }, { donation: { reference: { contains: q } } }] });
  const g = parseBloodGroup(f.bloodGroup);
  if (g) and.push({ bloodGroup: g });
  if (f.component && (COMPONENTS as readonly string[]).includes(f.component)) and.push({ component: f.component as BloodComponent });
  if (f.status && f.status in STATUS_LABEL) and.push({ status: f.status as InventoryStatus });
  const where: Prisma.InventoryUnitWhereInput = { AND: and };
  const [total, rows] = await Promise.all([
    db.inventoryUnit.count({ where }),
    db.inventoryUnit.findMany({
      where,
      orderBy: [{ expiresAt: "asc" }, { bagId: "asc" }],
      skip: (page - 1) * UNIT_PAGE_SIZE,
      take: UNIT_PAGE_SIZE,
      select: {
        id: true,
        bagId: true,
        bloodGroup: true,
        component: true,
        collectedAt: true,
        expiresAt: true,
        volumeMl: true,
        status: true,
        donation: { select: { id: true, reference: true } },
      },
    }),
  ]);
  return { total, rows, page, pageSize: UNIT_PAGE_SIZE };
}

export async function getUnit(id: string) {
  return db.inventoryUnit.findUnique({
    where: { id },
    include: {
      donation: { select: { id: true, reference: true, donatedAt: true, status: true } },
      donor: { select: { id: true, fullName: true } },
      events: { orderBy: [{ effectiveAt: "desc" }, { createdAt: "desc" }], include: { actor: { select: { name: true } } } },
      allocations: { include: { issuance: { select: { id: true, reference: true, status: true, issuedAt: true } } } },
    },
  });
}

export type UnitAction = "reserve" | "unreserve" | "discard";

/**
 * Manual status changes with conditional (compare-and-set) updates so concurrent requests can't
 * double-transition a unit. Every change writes a ledger event and an audit record.
 */
export async function changeUnitStatus(actor: Actor, unitId: string, action: UnitAction, reason: string | undefined, now = new Date()) {
  const note = reason?.trim().slice(0, 300) || undefined;
  if (action === "discard" && (!note || note.length < 3)) {
    throw new AppError("VALIDATION", "A reason is required to discard a unit.", { reason: ["Enter a reason (e.g. broken seal, failed screening)."] });
  }
  return db.$transaction(async (tx) => {
    await acquireWriteLock(tx);
    await expireDueUnitsTx(tx, now);
    const unit = await tx.inventoryUnit.findUnique({ where: { id: unitId } });
    if (!unit) throw new AppError("NOT_FOUND", "Unit not found.");

    let from: InventoryStatus[];
    let to: InventoryStatus;
    let type: "RESERVED" | "UNRESERVED" | "DISCARDED";
    if (action === "reserve") {
      from = ["AVAILABLE"];
      to = "RESERVED";
      type = "RESERVED";
    } else if (action === "unreserve") {
      from = ["RESERVED"];
      to = "AVAILABLE";
      type = "UNRESERVED";
    } else {
      from = ["AVAILABLE", "RESERVED", "EXPIRED"];
      to = "DISCARDED";
      type = "DISCARDED";
    }
    if (!from.includes(unit.status)) {
      throw new AppError("CONFLICT", `This unit is ${STATUS_LABEL[unit.status].toLowerCase()} and cannot be ${action === "discard" ? "discarded" : action + "d"}.`);
    }
    const r = await tx.inventoryUnit.updateMany({
      where: { id: unitId, status: unit.status },
      data: { status: to, statusChangedAt: now, statusNote: note ?? null },
    });
    if (r.count !== 1) throw new AppError("CONFLICT", "The unit was changed by someone else. Refresh and try again.");
    const wasInStock = (IN_STOCK_STATUSES as readonly string[]).includes(unit.status);
    await tx.inventoryEvent.create({
      data: {
        unitId,
        type,
        stockDelta: type === "DISCARDED" && wasInStock ? -1 : 0,
        bloodGroup: unit.bloodGroup,
        component: unit.component,
        effectiveAt: now,
        actorId: actor.id,
        note: note ?? null,
      },
    });
    await writeAudit(tx, actor, {
      action: `inventory.${action}`,
      entityType: "InventoryUnit",
      entityId: unitId,
      summary: `${unit.bagId}: ${STATUS_LABEL[unit.status]} → ${STATUS_LABEL[to]}${note ? ` (${note})` : ""}`,
    });
  }, WRITE_TX_OPTIONS);
}
