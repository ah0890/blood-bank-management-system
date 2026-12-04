import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRightLeft, Search, Send } from "lucide-react";
import { Badge, ButtonLink, Card, EmptyState, PageHeader, TableWrap, Td, Th, buttonClass } from "@/components/ui/primitives";
import { Input, Select } from "@/components/ui/form";
import { Pagination, parsePage, str } from "@/components/ui/pagination";
import { requireActorOrRedirect } from "@/server/auth/dal";
import { listIssuances } from "@/server/services/issuance";
import { BLOOD_GROUPS, bloodGroupLabel, COMPONENTS, COMPONENT_SHORT_LABEL } from "@/lib/domain/blood";
import { formatDisplayDate, ISO_DATE } from "@/lib/domain/dates";

export const metadata: Metadata = { title: "Blood issuance" };

export default async function IssuancePage({ searchParams }: PageProps<"/admin/issuance">) {
  await requireActorOrRedirect();
  const sp = await searchParams;
  const date = (v?: string) => (v && ISO_DATE.test(v) ? v : undefined);
  const filters = {
    q: str(sp.q),
    bloodGroup: str(sp.group),
    component: str(sp.component),
    status: str(sp.status),
    from: date(str(sp.from)),
    to: date(str(sp.to)),
    page: parsePage(sp.page),
  };
  const { rows, total, page, pageSize, settings } = await listIssuances(filters);
  const params = { q: filters.q, group: filters.bloodGroup, component: filters.component, status: filters.status, from: filters.from, to: filters.to };
  const hasFilters = Object.values(params).some(Boolean);

  return (
    <>
      <PageHeader
        title="Blood issuance"
        description="Complete issuance history. Records are never deleted; reversals are audited."
        actions={<ButtonLink href="/admin/issuance/new"><Send className="size-4" aria-hidden /> Issue blood</ButtonLink>}
      />
      <Card>
        <form method="get" className="grid gap-3 border-b border-line p-4 sm:grid-cols-2 lg:grid-cols-6" role="search" aria-label="Filter issuances">
          <div className="space-y-1.5 lg:col-span-2">
            <label htmlFor="q" className="block text-sm font-medium">Search</label>
            <Input id="q" name="q" defaultValue={filters.q} placeholder="Reference, patient, hospital" />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="group" className="block text-sm font-medium">Group</label>
            <Select id="group" name="group" defaultValue={filters.bloodGroup ?? ""}>
              <option value="">All</option>
              {BLOOD_GROUPS.map((g) => <option key={g} value={g}>{bloodGroupLabel(g)}</option>)}
            </Select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="component" className="block text-sm font-medium">Component</label>
            <Select id="component" name="component" defaultValue={filters.component ?? ""}>
              <option value="">All</option>
              {COMPONENTS.map((c) => <option key={c} value={c}>{COMPONENT_SHORT_LABEL[c]}</option>)}
            </Select>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="from" className="block text-sm font-medium">From</label>
            <Input id="from" name="from" type="date" defaultValue={filters.from} />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="to" className="block text-sm font-medium">To</label>
            <Input id="to" name="to" type="date" defaultValue={filters.to} />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="status" className="block text-sm font-medium">Status</label>
            <Select id="status" name="status" defaultValue={filters.status ?? ""}>
              <option value="">All</option>
              <option value="ISSUED">Issued</option>
              <option value="REVERSED">Reversed</option>
            </Select>
          </div>
          <div className="flex items-end gap-2 lg:col-span-5">
            <button type="submit" className={buttonClass("primary")}><Search className="size-4" aria-hidden /> Apply</button>
            {hasFilters ? <Link href="/admin/issuance" className={buttonClass("ghost")}>Clear</Link> : null}
          </div>
        </form>
        {rows.length === 0 ? (
          <EmptyState icon={<ArrowRightLeft className="size-6" aria-hidden />} title={hasFilters ? "No issuances match these filters" : "No blood issued yet"} />
        ) : (
          <TableWrap label="Issuances">
            <thead>
              <tr><Th>Date</Th><Th>Reference</Th><Th>Patient</Th><Th>Hospital</Th><Th>Blood</Th><Th className="text-right">Units</Th><Th>Issued by</Th><Th>Status</Th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-canvas/60">
                  <Td className="whitespace-nowrap">{formatDisplayDate(r.issuedAt, settings.timezone)}</Td>
                  <Td><Link href={`/admin/issuance/${r.id}`} className="font-mono text-xs text-brand-700 hover:underline">{r.reference}</Link></Td>
                  <Td>{r.patientName}</Td>
                  <Td className="text-ink-muted">{r.hospital}</Td>
                  <Td className="whitespace-nowrap">{bloodGroupLabel(r.bloodGroup)} · {COMPONENT_SHORT_LABEL[r.component]}</Td>
                  <Td className="text-right tabular-nums">{r._count.allocations}</Td>
                  <Td className="text-ink-muted">{r.issuedBy.name}</Td>
                  <Td>{r.status === "ISSUED" ? <Badge tone="success">Issued</Badge> : <Badge tone="warning">Reversed</Badge>}</Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
        <Pagination page={page} pageSize={pageSize} total={total} basePath="/admin/issuance" params={params} />
      </Card>
    </>
  );
}
