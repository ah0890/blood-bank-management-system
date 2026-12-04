import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Alert, Badge, BloodGroupPill, Card, CardHeader, PageHeader, TableWrap, Td, Th } from "@/components/ui/primitives";
import { UnitStatusBadge } from "@/components/admin/badges";
import { VoidDonationButton } from "@/components/admin/void-donation";
import { requireActorOrRedirect } from "@/server/auth/dal";
import { getDonation } from "@/server/services/donations";
import { getSettings } from "@/server/services/settings";
import { bloodGroupLabel, COMPONENT_LABEL } from "@/lib/domain/blood";
import { expiryBusinessDate, formatBusinessDate, formatDisplayDate, formatDisplayDateTime } from "@/lib/domain/dates";

export const metadata: Metadata = { title: "Donation" };

export default async function DonationPage({ params, searchParams }: PageProps<"/admin/donations/[id]">) {
  const actor = await requireActorOrRedirect();
  const { id } = await params;
  const sp = await searchParams;
  const [d, settings] = await Promise.all([getDonation(id), getSettings()]);
  if (!d) notFound();
  const tz = settings.timezone;
  const canVoid = actor.role === "ADMIN" && d.status === "COMPLETED" && d.units.every((u) => u.status !== "USED");

  return (
    <>
      <PageHeader
        title={<span className="font-mono">{d.reference}</span>}
        breadcrumbs={[{ label: "Donations", href: "/admin/donations" }, { label: d.reference }]}
        actions={canVoid ? <VoidDonationButton id={d.id} /> : null}
      />
      {sp.saved ? <Alert tone="success" className="mb-4" live>Donation recorded and {d.units.length} bag(s) added to inventory.</Alert> : null}
      {sp.duplicate ? <Alert tone="info" className="mb-4" live>This form was already submitted — showing the original donation. No duplicate was created.</Alert> : null}
      {d.status === "VOIDED" ? (
        <Alert tone="warning" className="mb-4" title="Voided donation">
          Voided {d.voidedAt ? formatDisplayDateTime(d.voidedAt, tz) : ""}: {d.voidReason}
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="p-5">
          <div className="flex items-center gap-3">
            <BloodGroupPill label={bloodGroupLabel(d.bloodGroup)} size="lg" />
            <div>
              <Link href={`/admin/donors/${d.donor.id}`} className="font-semibold hover:underline">{d.donor.fullName}</Link>
              <p className="text-sm text-ink-subtle">{d.status === "COMPLETED" ? <Badge tone="success">Completed</Badge> : <Badge tone="warning">Voided</Badge>}</p>
            </div>
          </div>
          <dl className="mt-4 space-y-2 border-t border-line pt-4 text-sm">
            <div className="flex justify-between gap-3"><dt className="text-ink-subtle">Donation date</dt><dd>{formatDisplayDate(d.donatedAt, tz)}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-ink-subtle">Units collected</dt><dd>{d.units.length}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-ink-subtle">Recorded by</dt><dd>{d.recordedBy?.name ?? "—"}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-ink-subtle">Recorded at</dt><dd>{formatDisplayDateTime(d.createdAt, tz)}</dd></div>
          </dl>
          {d.notes ? <p className="mt-4 whitespace-pre-wrap rounded-md bg-canvas p-3 text-sm">{d.notes}</p> : null}
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="Inventory bags" />
          <TableWrap label="Bags from this donation">
            <thead>
              <tr><Th>Bag ID</Th><Th>Component</Th><Th>Volume</Th><Th>Expiry</Th><Th>Status</Th></tr>
            </thead>
            <tbody>
              {d.units.map((u) => (
                <tr key={u.id}>
                  <Td><Link href={`/admin/inventory/${u.id}`} className="font-mono text-xs text-brand-700 hover:underline">{u.bagId}</Link></Td>
                  <Td>{COMPONENT_LABEL[u.component]}</Td>
                  <Td>{u.volumeMl ? `${u.volumeMl} ml` : "—"}</Td>
                  <Td className="whitespace-nowrap">{formatBusinessDate(expiryBusinessDate(u.expiresAt, tz))}</Td>
                  <Td><UnitStatusBadge status={u.status} /></Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        </Card>
      </div>
    </>
  );
}
