import Link from "next/link";
import { AlertTriangle, Clock } from "lucide-react";
import { Card, cn } from "@/components/ui/primitives";
import { bloodGroupLabel, COMPONENTS, COMPONENT_SHORT_LABEL } from "@/lib/domain/blood";
import type { GroupStock } from "@/server/services/inventory";

const LEVEL_STYLE = {
  OUT: { ring: "border-danger-600/40", chip: "bg-danger-50 text-danger-700", text: "Out of stock" },
  LOW: { ring: "border-warning-500/50", chip: "bg-warning-50 text-warning-700", text: "Low stock" },
  OK: { ring: "border-line", chip: "bg-success-50 text-success-700", text: "In stock" },
};

export function StockCards({ stock, showComponents = true }: { stock: GroupStock[]; showComponents?: boolean }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {stock.map((s) => {
        const style = LEVEL_STYLE[s.level];
        return (
          <li key={s.bloodGroup}>
            <Link href={`/admin/inventory?group=${s.bloodGroup}&status=AVAILABLE`} className="block h-full rounded-[var(--radius-card)]">
              <Card className={cn("h-full p-4 transition-shadow hover:shadow-[var(--shadow-raised)]", style.ring)}>
                <div className="flex items-start justify-between gap-2">
                  <span className="text-2xl font-bold tracking-tight text-brand-800">{bloodGroupLabel(s.bloodGroup)}</span>
                  <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", style.chip)}>{style.text}</span>
                </div>
                <p className="mt-2 text-3xl font-semibold tabular-nums">{s.available}</p>
                <p className="text-xs text-ink-subtle">
                  available{s.reserved ? ` · ${s.reserved} reserved` : ""} · min {s.threshold}
                </p>
                {showComponents ? (
                  <p className="mt-2 text-[11px] leading-snug text-ink-subtle">
                    {COMPONENTS.filter((c) => s.byComponent[c] > 0).map((c) => `${COMPONENT_SHORT_LABEL[c]} ${s.byComponent[c]}`).join(" · ") || "No available units"}
                  </p>
                ) : null}
                {s.level !== "OK" || s.nearExpiry > 0 ? (
                  <div className="mt-2 space-y-1 text-xs">
                    {s.level !== "OK" ? (
                      <p className="flex items-center gap-1 font-medium text-warning-700"><AlertTriangle className="size-3.5" aria-hidden /> Below threshold</p>
                    ) : null}
                    {s.nearExpiry > 0 ? (
                      <p className="flex items-center gap-1 text-ink-muted"><Clock className="size-3.5" aria-hidden /> {s.nearExpiry} near expiry</p>
                    ) : null}
                  </div>
                ) : null}
              </Card>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
