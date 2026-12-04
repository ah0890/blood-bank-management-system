import { Badge } from "@/components/ui/primitives";
import { ELIGIBILITY_REASON_LABEL, type Eligibility } from "@/lib/domain/eligibility";
import { formatBusinessDate } from "@/lib/domain/dates";
import { STATUS_LABEL, type InventoryStatus } from "@/lib/domain/blood";

export function EligibilityBadge({ eligibility, detailed }: { eligibility: Eligibility; detailed?: boolean }) {
  if (eligibility.eligible) return <Badge tone="success">Eligible</Badge>;
  const reason = eligibility.reasons.map((r) => ELIGIBILITY_REASON_LABEL[r]).join(", ");
  return (
    <span className="inline-flex flex-col gap-0.5">
      <Badge tone="warning">Not eligible</Badge>
      {detailed ? (
        <span className="text-xs text-ink-subtle">
          {reason}
          {eligibility.nextEligibleDate ? ` · eligible from ${formatBusinessDate(eligibility.nextEligibleDate)}` : ""}
        </span>
      ) : null}
    </span>
  );
}

export function AvailabilityBadge({ available }: { available: boolean }) {
  return available ? <Badge tone="info">Available</Badge> : <Badge>Unavailable</Badge>;
}

export function ConsentBadge({ consent }: { consent: boolean }) {
  return consent ? <Badge tone="brand">Public consent</Badge> : <Badge>No public consent</Badge>;
}

const STATUS_TONE: Record<InventoryStatus, "success" | "info" | "neutral" | "danger" | "warning"> = {
  AVAILABLE: "success",
  RESERVED: "info",
  USED: "neutral",
  EXPIRED: "danger",
  DISCARDED: "warning",
};

export function UnitStatusBadge({ status }: { status: InventoryStatus }) {
  return <Badge tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Badge>;
}
