import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BloodGroupPill, Card, CardHeader, PageHeader, TableWrap, Td, Th } from "@/components/ui/primitives";
import { UnitStatusBadge } from "@/components/admin/badges";
import { UnitActions } from "@/components/admin/unit-actions";
import { requireActorOrRedirect } from "@/server/auth/dal";
import { getSettings } from "@/server/services/settings";
import { expireDueUnits, getUnit } from "@/server/services/inventory";
import { bloodGroupLabel, COMPONENT_LABEL } from "@/lib/domain/blood";
import { expiryBusinessDate, formatBusinessDate, formatDisplayDate, formatDisplayDateTime } from "@/lib/domain/dates";

export const metadata: Metadata = { title: "Inventory unit" };

const EVENT_LABEL: Record<string, string> = {
  COLLECTED: "Collected",
  ISSUED: "Issued",
  RETURNED: "Returned to stock",
  EXPIRED: "Expired",
  DISCARDED: "Discarded",
  RESERVED: "Reserved",
  UNRESERVED: "Reservation released",
};

export default async function UnitPage({ params }: PageProps<"/admin/inventory/[id]">) {
  await requireActorOrRedirect();
  const { id } = await params;
  await expireDueUnits();
  const [u, settings] = await Promise.all([getUnit(id), getSettings()]);
  if (!u) notFound();
  const tz = settings.timezone;

  return (
    <>
      <PageHeader title={<span className="font-mono">{u.bagId}</span>} breadcrumbs={[{ label: "Inventory", href: "/admin/inventory" }, { label: u.bagId }]} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6">
          <Card className="p-5">
            <div className="flex items-center gap-3">
              <BloodGroupPill label={bloodGroupLabel(u.bloodGroup)} size="lg" />
              <div>
                <p className="font-semibold">{COMPONENT_LABEL[u.component]}</p>
                <UnitStatusBadge status={u.status} />
              </div>
            </div>
            <dl className="mt-4 space-y-2 border-t border-line pt-4 text-sm">
              <div className="flex justify-between gap-3"><dt className="text-ink-subtle">Collected</dt><dd>{formatDisplayDate(u.collectedAt, tz)}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-ink-subtle">Usable through</dt><dd>{formatBusinessDate(expiryBusinessDate(u.expiresAt, tz))}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-ink-subtle">Volume</dt><dd>{u.volumeMl ? `${u.volumeMl} ml` : "—"}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-ink-subtle">Donation</dt><dd><Link href={`/admin/donations/${u.donation.id}`} className="font-mono text-xs text-brand-700 hover:underline">{u.donation.reference}</Link></dd></div>
              <div className="flex justify-between gap-3"><dt className="text-ink-subtle">Donor</dt><dd><Link href={`/admin/donors/${u.donor.id}`} className="hover:underline">{u.donor.fullName}</Link></dd></div>
              {u.statusNote ? <div className="flex justify-between gap-3"><dt className="text-ink-subtle">Note</dt><dd className="text-right">{u.statusNote}</dd></div> : null}
            </dl>
          </Card>
          <Card>
            <CardHeader title="Actions" description="Issuing is done from Blood Issuance (FEFO)." />
            <div className="p-5"><UnitActions id={u.id} status={u.status} /></div>
          </Card>
        </div>
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="Inventory ledger" description="Append-only history of this unit." />
            <TableWrap label="Unit events">
              <thead><tr><Th>Effective</Th><Th>Event</Th><Th className="text-right">Stock</Th><Th>By</Th><Th>Note</Th></tr></thead>
              <tbody>
                {u.events.map((e) => (
                  <tr key={e.id}>
                    <Td className="whitespace-nowrap">{formatDisplayDateTime(e.effectiveAt, tz)}</Td>
                    <Td>{EVENT_LABEL[e.type] ?? e.type}</Td>
                    <Td className="text-right tabular-nums">{e.stockDelta > 0 ? `+${e.stockDelta}` : e.stockDelta}</Td>
                    <Td className="text-ink-muted">{e.actor?.name ?? "System"}</Td>
                    <Td className="text-ink-muted">{e.note ?? ""}</Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          </Card>
          {u.allocations.length ? (
            <Card>
              <CardHeader title="Issuance allocations" />
              <ul className="divide-y divide-line">
                {u.allocations.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm">
                    <Link href={`/admin/issuance/${a.issuance.id}`} className="font-mono text-xs text-brand-700 hover:underline">{a.issuance.reference}</Link>
                    <span className="text-ink-muted">{formatDisplayDate(a.issuance.issuedAt, tz)} · {a.releasedAt ? "Released (reversed)" : "Active"}</span>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
        </div>
      </div>
    </>
  );
}
