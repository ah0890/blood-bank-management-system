import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Alert, Badge, BloodGroupPill, Card, CardHeader, PageHeader, TableWrap, Td, Th } from "@/components/ui/primitives";
import { UnitStatusBadge } from "@/components/admin/badges";
import { ReverseIssuanceButton } from "@/components/admin/reverse-issuance";
import { requireActorOrRedirect } from "@/server/auth/dal";
import { getIssuance } from "@/server/services/issuance";
import { getSettings } from "@/server/services/settings";
import { bloodGroupLabel, COMPONENT_LABEL } from "@/lib/domain/blood";
import { expiryBusinessDate, formatBusinessDate, formatDisplayDate, formatDisplayDateTime } from "@/lib/domain/dates";

export const metadata: Metadata = { title: "Issuance" };

export default async function IssuanceDetailPage({ params, searchParams }: PageProps<"/admin/issuance/[id]">) {
  const actor = await requireActorOrRedirect();
  const { id } = await params;
  const sp = await searchParams;
  const [iss, settings] = await Promise.all([getIssuance(id), getSettings()]);
  if (!iss) notFound();
  const tz = settings.timezone;

  return (
    <>
      <PageHeader
        title={<span className="font-mono">{iss.reference}</span>}
        breadcrumbs={[{ label: "Blood issuance", href: "/admin/issuance" }, { label: iss.reference }]}
        actions={actor.role === "ADMIN" && iss.status === "ISSUED" ? <ReverseIssuanceButton id={iss.id} /> : null}
      />
      {sp.saved ? <Alert tone="success" className="mb-4" live>Blood issued: {iss.allocations.length} unit(s) allocated by earliest expiry.</Alert> : null}
      {sp.duplicate ? <Alert tone="info" className="mb-4" live>This form was already submitted — showing the original issuance. Nothing was issued twice.</Alert> : null}
      {iss.status === "REVERSED" ? (
        <Alert tone="warning" className="mb-4" title="Reversed">
          Reversed {iss.reversedAt ? formatDisplayDateTime(iss.reversedAt, tz) : ""} by {iss.reversedBy?.name ?? "—"}: {iss.reversalReason}
        </Alert>
      ) : null}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="p-5">
          <div className="flex items-center gap-3">
            <BloodGroupPill label={bloodGroupLabel(iss.bloodGroup)} size="lg" />
            <div>
              <p className="font-semibold">{COMPONENT_LABEL[iss.component]}</p>
              {iss.status === "ISSUED" ? <Badge tone="success">Issued</Badge> : <Badge tone="warning">Reversed</Badge>}
            </div>
          </div>
          <dl className="mt-4 space-y-2 border-t border-line pt-4 text-sm">
            {[
              ["Patient", iss.patientName],
              ["Hospital", iss.hospital],
              ["Issue date", formatDisplayDate(iss.issuedAt, tz)],
              ["Units", String(iss.unitsRequested)],
              ["Purpose", iss.purpose],
              ["Reference no.", iss.externalReference ?? "—"],
              ["Issued by", `${iss.issuedBy.name}`],
              ["Recorded", formatDisplayDateTime(iss.createdAt, tz)],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3"><dt className="text-ink-subtle">{k}</dt><dd className="text-right">{v}</dd></div>
            ))}
          </dl>
          {iss.notes ? <p className="mt-4 whitespace-pre-wrap rounded-md bg-canvas p-3 text-sm">{iss.notes}</p> : null}
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="Allocated bags" description="Allocated First-Expiry-First-Out." />
          <TableWrap label="Allocated bags">
            <thead><tr><Th>Bag ID</Th><Th>Collected</Th><Th>Expiry</Th><Th>Volume</Th><Th>Current status</Th><Th>Allocation</Th></tr></thead>
            <tbody>
              {iss.allocations.map((a) => (
                <tr key={a.id}>
                  <Td><Link href={`/admin/inventory/${a.unit.id}`} className="font-mono text-xs text-brand-700 hover:underline">{a.unit.bagId}</Link></Td>
                  <Td className="whitespace-nowrap">{formatDisplayDate(a.unit.collectedAt, tz)}</Td>
                  <Td className="whitespace-nowrap">{formatBusinessDate(expiryBusinessDate(a.unit.expiresAt, tz))}</Td>
                  <Td>{a.unit.volumeMl ? `${a.unit.volumeMl} ml` : "—"}</Td>
                  <Td><UnitStatusBadge status={a.unit.status} /></Td>
                  <Td>{a.releasedAt ? <Badge>Released</Badge> : <Badge tone="info">Active</Badge>}</Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        </Card>
      </div>
    </>
  );
}
