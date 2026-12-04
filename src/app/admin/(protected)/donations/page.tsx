import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardList, ClipboardPlus, Search } from "lucide-react";
import { Badge, ButtonLink, Card, EmptyState, PageHeader, TableWrap, Td, Th, buttonClass } from "@/components/ui/primitives";
import { Input, Select } from "@/components/ui/form";
import { Pagination, parsePage, str } from "@/components/ui/pagination";
import { requireActorOrRedirect } from "@/server/auth/dal";
import { listDonations } from "@/server/services/donations";
import { BLOOD_GROUPS, bloodGroupLabel } from "@/lib/domain/blood";
import { formatDisplayDate, ISO_DATE } from "@/lib/domain/dates";

export const metadata: Metadata = { title: "Donations" };

export default async function DonationsPage({ searchParams }: PageProps<"/admin/donations">) {
  await requireActorOrRedirect();
  const sp = await searchParams;
  const date = (v?: string) => (v && ISO_DATE.test(v) ? v : undefined);
  const filters = { q: str(sp.q), bloodGroup: str(sp.group), from: date(str(sp.from)), to: date(str(sp.to)), page: parsePage(sp.page) };
  const { rows, total, page, pageSize, settings } = await listDonations(filters);
  const params = { q: filters.q, group: filters.bloodGroup, from: filters.from, to: filters.to };
  const hasFilters = Object.values(params).some(Boolean);

  return (
    <>
      <PageHeader
        title="Donations"
        description="Every donation creates its inventory bags in a single transaction."
        actions={
          <ButtonLink href="/admin/donations/new">
            <ClipboardPlus className="size-4" aria-hidden /> Record donation
          </ButtonLink>
        }
      />
      <Card>
        <form method="get" className="grid gap-3 border-b border-line p-4 sm:grid-cols-2 lg:grid-cols-5" role="search" aria-label="Filter donations">
          <div className="space-y-1.5 lg:col-span-2">
            <label htmlFor="q" className="block text-sm font-medium">Search</label>
            <Input id="q" name="q" defaultValue={filters.q} placeholder="Reference or donor name" />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="group" className="block text-sm font-medium">Blood group</label>
            <Select id="group" name="group" defaultValue={filters.bloodGroup ?? ""}>
              <option value="">All</option>
              {BLOOD_GROUPS.map((g) => (
                <option key={g} value={g}>{bloodGroupLabel(g)}</option>
              ))}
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
          <div className="flex items-end gap-2">
            <button type="submit" className={buttonClass("primary")}><Search className="size-4" aria-hidden /> Apply</button>
            {hasFilters ? <Link href="/admin/donations" className={buttonClass("ghost")}>Clear</Link> : null}
          </div>
        </form>
        {rows.length === 0 ? (
          <EmptyState icon={<ClipboardList className="size-6" aria-hidden />} title={hasFilters ? "No donations match these filters" : "No donations recorded yet"} />
        ) : (
          <TableWrap label="Donations">
            <thead>
              <tr>
                <Th>Date</Th>
                <Th>Reference</Th>
                <Th>Donor</Th>
                <Th>Group</Th>
                <Th className="text-right">Units</Th>
                <Th>Recorded by</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((d) => (
                <tr key={d.id} className="hover:bg-canvas/60">
                  <Td className="whitespace-nowrap">{formatDisplayDate(d.donatedAt, settings.timezone)}</Td>
                  <Td><Link href={`/admin/donations/${d.id}`} className="font-mono text-xs text-brand-700 hover:underline">{d.reference}</Link></Td>
                  <Td><Link href={`/admin/donors/${d.donor.id}`} className="hover:underline">{d.donor.fullName}</Link></Td>
                  <Td>{bloodGroupLabel(d.bloodGroup)}</Td>
                  <Td className="text-right tabular-nums">{d._count.units}</Td>
                  <Td className="text-ink-muted">{d.recordedBy?.name ?? "—"}</Td>
                  <Td>{d.status === "COMPLETED" ? <Badge tone="success">Completed</Badge> : <Badge tone="warning">Voided</Badge>}</Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
        <Pagination page={page} pageSize={pageSize} total={total} basePath="/admin/donations" params={params} />
      </Card>
    </>
  );
}
