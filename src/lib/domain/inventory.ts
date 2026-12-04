import type { BloodComponent, BloodGroup } from "./blood";

/** Default operational shelf-life policy (editable in Settings → Component policies). */
export const DEFAULT_COMPONENT_POLICIES: Record<
  BloodComponent,
  { shelfLifeDays: number; defaultVolumeMl: number | null }
> = {
  WHOLE_BLOOD: { shelfLifeDays: 35, defaultVolumeMl: 450 },
  RBC: { shelfLifeDays: 42, defaultVolumeMl: 280 },
  PLASMA: { shelfLifeDays: 365, defaultVolumeMl: 250 },
  PLATELETS: { shelfLifeDays: 5, defaultVolumeMl: 50 },
};

export const DEFAULT_LOW_STOCK_THRESHOLD = 5;

/** First-Expiry-First-Out ordering: earliest expiry, then earliest collection, then bag ID. */
export function compareFefo(
  a: { expiresAt: Date; collectedAt: Date; bagId: string },
  b: { expiresAt: Date; collectedAt: Date; bagId: string },
): number {
  return (
    a.expiresAt.getTime() - b.expiresAt.getTime() ||
    a.collectedAt.getTime() - b.collectedAt.getTime() ||
    a.bagId.localeCompare(b.bagId)
  );
}

/** A unit can be issued only while AVAILABLE and not yet expired at `at`. */
export function isIssuable(
  unit: { status: string; expiresAt: Date; collectedAt: Date },
  at: Date,
  now: Date = new Date(),
): boolean {
  return (
    unit.status === "AVAILABLE" &&
    unit.expiresAt.getTime() > now.getTime() &&
    unit.expiresAt.getTime() > at.getTime() &&
    unit.collectedAt.getTime() <= at.getTime()
  );
}

export function isNearExpiry(expiresAt: Date, nearExpiryDays: number, now: Date = new Date()): boolean {
  const ms = expiresAt.getTime() - now.getTime();
  return ms > 0 && ms <= nearExpiryDays * 24 * 60 * 60 * 1000;
}

export type StockLevel = "OUT" | "LOW" | "OK";

export function stockLevel(available: number, threshold: number): StockLevel {
  if (available <= 0) return "OUT";
  if (available < threshold) return "LOW";
  return "OK";
}

/**
 * Validates a recorded expiry against the component policy. Expiry dates are entered per
 * unit (labels differ by bag/anticoagulant), but must be after collection and within the
 * configured maximum shelf life.
 */
export function validateExpiry(
  collectedDate: string,
  expiryDate: string,
  shelfLifeDays: number,
  daysBetween: (from: string, to: string) => number,
): string | null {
  const days = daysBetween(collectedDate, expiryDate);
  if (days < 0) return "Expiry date cannot be before the collection date.";
  if (days === 0 && shelfLifeDays > 0) return "Expiry date must be after the collection date.";
  if (days > shelfLifeDays) return `Expiry exceeds the configured shelf life of ${shelfLifeDays} days.`;
  return null;
}

export type GroupCount = Record<BloodGroup, number>;
