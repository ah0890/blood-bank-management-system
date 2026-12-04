import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "../db";
import { AppError } from "../errors";
import { getSettings } from "./settings";
import { expireDueUnits } from "./inventory";
import { BLOOD_GROUPS, COMPONENTS, type BloodComponent, type BloodGroup } from "@/lib/domain/blood";
import { businessDate, businessDayRange, parseIsoDate, shiftBusinessDate, todayBusinessDate } from "@/lib/domain/dates";

export type ReportRow = {
  opening: number;
  added: number;
  issued: number;
  returned: number;
  expired: number;
  discarded: number;
  netChange: number; // added − issued (as specified)
  closing: number;
};

export type DailyReport = {
  date: string;
  timezone: string;
  component: BloodComponent | null;
  isToday: boolean;
  generatedAt: Date;
  byGroup: Record<BloodGroup, ReportRow>;
  byComponent: Record<BloodComponent, ReportRow>;
  totals: ReportRow;
};

const empty = (): ReportRow => ({ opening: 0, added: 0, issued: 0, returned: 0, expired: 0, discarded: 0, netChange: 0, closing: 0 });

function add(row: ReportRow, type: string, delta: number, count: number) {
  if (type === "COLLECTED") row.added += count;
  else if (type === "ISSUED") row.issued += count;
  else if (type === "RETURNED") row.returned += count;
  else if (type === "EXPIRED" && delta < 0) row.expired += count;
  else if (type === "DISCARDED" && delta < 0) row.discarded += count;
}

export function validateReportDate(date: string | undefined, tz: string, now = new Date()): string {
  const today = todayBusinessDate(tz, now);
  if (!date) return today;
  if (!parseIsoDate(date)) throw new AppError("VALIDATION", "Select a valid report date.");
  if (date > today) throw new AppError("VALIDATION", "Reports cannot be generated for future dates.");
  return date;
}

/**
 * Daily report computed from the append-only inventory ledger:
 *   opening = Σ stockDelta of events effective before the day starts
 *   closing = Σ stockDelta of events effective before the day ends
 * so historical days stay accurate regardless of later changes. By construction
 *   closing = opening + added − issued + returned − expired − discarded.
 */
export async function dailyReport(dateInput: string | undefined, componentInput?: string, now = new Date()): Promise<DailyReport> {
  await expireDueUnits(now);
  const settings = await getSettings();
  const tz = settings.timezone;
  const date = validateReportDate(dateInput, tz, now);
  const component = componentInput && (COMPONENTS as readonly string[]).includes(componentInput) ? (componentInput as BloodComponent) : null;
  const { start, end } = businessDayRange(date, tz);
  const base: Prisma.InventoryEventWhereInput = component ? { component } : {};

  const [openingRows, closingRows, dayRows] = await Promise.all([
    db.inventoryEvent.groupBy({ by: ["bloodGroup", "component"], where: { ...base, effectiveAt: { lt: start } }, _sum: { stockDelta: true } }),
    db.inventoryEvent.groupBy({ by: ["bloodGroup", "component"], where: { ...base, effectiveAt: { lt: end } }, _sum: { stockDelta: true } }),
    db.inventoryEvent.groupBy({
      by: ["bloodGroup", "component", "type", "stockDelta"],
      where: { ...base, effectiveAt: { gte: start, lt: end } },
      _count: { _all: true },
    }),
  ]);

  const byGroup = Object.fromEntries(BLOOD_GROUPS.map((g) => [g, empty()])) as Record<BloodGroup, ReportRow>;
  const byComponent = Object.fromEntries(COMPONENTS.map((c) => [c, empty()])) as Record<BloodComponent, ReportRow>;
  const totals = empty();

  for (const r of openingRows) {
    const v = r._sum.stockDelta ?? 0;
    byGroup[r.bloodGroup].opening += v;
    byComponent[r.component].opening += v;
    totals.opening += v;
  }
  for (const r of closingRows) {
    const v = r._sum.stockDelta ?? 0;
    byGroup[r.bloodGroup].closing += v;
    byComponent[r.component].closing += v;
    totals.closing += v;
  }
  for (const r of dayRows) {
    for (const row of [byGroup[r.bloodGroup], byComponent[r.component], totals]) add(row, r.type, r.stockDelta, r._count._all);
  }
  for (const row of [...Object.values(byGroup), ...Object.values(byComponent), totals]) row.netChange = row.added - row.issued;

  return { date, timezone: tz, component, isToday: date === todayBusinessDate(tz, now), generatedAt: now, byGroup, byComponent, totals };
}

export type TrendPoint = { date: string; added: number; issued: number };

/** Units added vs issued per business day for the `days` days ending at `endDate` (inclusive). */
export async function addedVsIssuedTrend(endDate: string, days: number, component?: BloodComponent | null): Promise<TrendPoint[]> {
  const settings = await getSettings();
  const tz = settings.timezone;
  const startDate = shiftBusinessDate(endDate, -(days - 1));
  const start = businessDayRange(startDate, tz).start;
  const end = businessDayRange(endDate, tz).end;
  const events = await db.inventoryEvent.findMany({
    where: { type: { in: ["COLLECTED", "ISSUED"] }, effectiveAt: { gte: start, lt: end }, ...(component ? { component } : {}) },
    select: { type: true, effectiveAt: true },
  });
  const points = new Map<string, TrendPoint>();
  for (let i = 0; i < days; i++) {
    const d = shiftBusinessDate(startDate, i);
    points.set(d, { date: d, added: 0, issued: 0 });
  }
  for (const e of events) {
    const p = points.get(businessDate(e.effectiveAt, tz));
    if (!p) continue;
    if (e.type === "COLLECTED") p.added++;
    else p.issued++;
  }
  return [...points.values()];
}

export type GroupActivity = { bloodGroup: BloodGroup; added: number; issued: number };

/** Added vs issued per blood group over the `days` days ending at `endDate`. */
export async function groupActivity(endDate: string, days: number, component?: BloodComponent | null): Promise<GroupActivity[]> {
  const settings = await getSettings();
  const tz = settings.timezone;
  const start = businessDayRange(shiftBusinessDate(endDate, -(days - 1)), tz).start;
  const end = businessDayRange(endDate, tz).end;
  const rows = await db.inventoryEvent.groupBy({
    by: ["bloodGroup", "type"],
    where: { type: { in: ["COLLECTED", "ISSUED"] }, effectiveAt: { gte: start, lt: end }, ...(component ? { component } : {}) },
    _count: { _all: true },
  });
  return BLOOD_GROUPS.map((g) => ({
    bloodGroup: g,
    added: rows.find((r) => r.bloodGroup === g && r.type === "COLLECTED")?._count._all ?? 0,
    issued: rows.find((r) => r.bloodGroup === g && r.type === "ISSUED")?._count._all ?? 0,
  }));
}
