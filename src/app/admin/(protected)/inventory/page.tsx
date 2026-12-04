import type { Metadata } from "next";
import Link from "next/link";
import { Clock, Package, Search, TriangleAlert } from "lucide-react";
import { Alert, Card, CardHeader, EmptyState, PageHeader, TableWrap, Td, Th, buttonClass } from "@/components/ui/primitives";
import { Input, Select } from "@/components/ui/form";
import { Pagination, parsePage, str } from "@/components/ui/pagination";
import { StockCards } from "@/components/admin/stock-cards";
import { UnitStatusBadge } from "@/components/admin/badges";
import { requireActorOrRedirect } from "@/server/auth/dal";
import { getSettings } from "@/server/services/settings";
import { expiredAwaitingDisposal, expireDueUnits, listUnits, nearExpiryUnits, stockSummary } from "@/server/services/inventory";
import { BLOOD_GROUPS, bloodGroupLabel, COMPONENTS, COMPONENT_SHORT_LABEL, INVENTORY_STATUSES, STATUS_LABEL } from "@/lib/domain/blood";
import { expiryBusinessDate, formatBusinessDate, formatDisplayDate } from "@/lib/domain/dates";

export const metadata: Metadata = { title: "Blood inventory" };

function MiniUnitList({ rows, tz, empty }: { rows: { id: string; bagId: string; bloodGroup: Parameters<typeof bloodGroupLabel>[0]; component: keyof typeof COMPONENT_SHORT_LABEL; expiresAt: Date }[]; tz: string; empty: string }) {
  if (rows.length === 0) return <p className="px-5 py-6 text-sm text-ink-subtle">{empty}</p>;
  return (
    <TableWrap label="Units">
      <thead><tr><Th>Bag</Th><Th>Group</Th><Th>Component</Th><Th>Expiry</Th></tr></thead>
      <tbody>
        {rows.map((u) => (
          <tr key={u.id}>
            <Td><Link href={`/admin/inventory/${u.id}`} className="font-mono text-xs text-brand-700 hover:underline">{u.bagId}</Link></Td>
            <Td>{bloodGroupLabel(u.bloodGroup)}</Td>
            <Td>{COMPONENT_SHORT_LABEL[u.component]}</Td>
            <Td className="whitespace-nowrap">{formatBusinessDate(expiryBusinessDate(u.expiresAt, tz))}</Td>
          </tr>
        ))}
      </tbody>
    </TableWrap>
  );
}

export default async function InventoryPage({ searchParams }: PageProps<"/admin/inventory">) {
  await requireActorOrRedirect();
  const sp = await searchParams;
  await expireDueUnits();
  const settings = await getSettings();
  const filters = { q: str(sp.q), bloodGroup: str(sp.group), component: str(sp.component), status: str(sp.status), page: parsePage(sp.page) };
  const [stock, near, expired, units] = await Promise.all([
    stockSummary(settings),
    nearExpiryUnits(settings),
    expiredAwaitingDisposal(),
    listUnits(filters),
  ]);
  const tz = settings.timezone;
  const params = { q: filters.q, group: filters.bloodGroup, component: filters.component, status: filters.status };
  const hasFilters = Object.values(params).some(Boolean);
  const low = stock.filter((s) => s.level !== "OK");

  return (
    <>
      <PageHeader
        title="Blood inventory"
        description="Counts are calculated live from individual bag records. Expired units are excluded automatically and can never be issued."
      />
      {low.length ? (
        <Alert tone="warning" className="mb-4" title="Low stock">
          {low.map((s) => `${bloodGroupLabel(s.bloodGroup)} (${s.available}/${s.threshold})`).join(", ")} — below the configured minimum.
        </Alert>
      ) : null}

      <section aria-label="Stock by blood group" className="mb-6">
        <StockCards stock={stock} />
      </section>

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title={<span className="flex items-center gap-2"><Clock className="size-4 text-warning-700" aria-hidden /> Near expiry</span>} description={`In stock and expiring within ${settings.nearExpiryDays} days`} />
          <MiniUnitList rows={near} tz={tz} empty="No units are close to expiry." />
        </Card>
        <Card>
          <CardHeader
            title={<span className="flex items-center gap-2"><TriangleAlert className="size-4 text-danger-700" aria-hidden /> Expired — awaiting disposal</span>}
            description={`${expired.total} unit(s). Open a unit to record its disposal.`}
          />
          <MiniUnitList rows={expired.rows} tz={tz} empty="No expired units awaiting disposal." />
        </Card>
      </div>

      <Card>
        <CardHeader title="All units" />
        <form method="get" className="grid gap-3 border-b border-line p-4 sm:grid-cols-2 lg:grid-cols-5" role="search" aria-label="Filter units">
          <div className="space-y-1.5 lg:col-span-2">
            <label htmlFor="q" className="block text-sm font-medium">Bag ID or donation reference</label>
            <Input id="q" name="q" defaultValue={filters.q} />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="group" className="block text-sm font-medium">Blood group</label>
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
            <label htmlFor="status" className="block text-sm font-medium">Status</label>
            <Select id="status" name="status" defaultValue={filters.status ?? ""}>
              <option value="">All</option>
              {INVENTORY_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
            </Select>
          </div>
          <div className="flex items-end gap-2 lg:col-span-5">
            <button type="submit" className={buttonClass("primary")}><Search className="size-4" aria-hidden /> Apply</button>
            {hasFilters ? <Link href="/admin/inventory" className={buttonClass("ghost")}>Clear</Link> : null}
          </div>
        </form>
        {units.rows.length === 0 ? (
          <EmptyState icon={<Package className="size-6" aria-hidden />} title={hasFilters ? "No units match these filters" : "No inventory yet"}>
            Units are created when a donation is recorded.
          </EmptyState>
        ) : (
          <TableWrap label="Inventory units">
            <thead>
              <tr><Th>Bag ID</Th><Th>Group</Th><Th>Component</Th><Th>Collected</Th><Th>Expiry</Th><Th>Volume</Th><Th>Status</Th><Th>Donation</Th></tr>
            </thead>
            <tbody>
              {units.rows.map((u) => (
                <tr key={u.id} className="hover:bg-canvas/60">
                  <Td><Link href={`/admin/inventory/${u.id}`} className="font-mono text-xs text-brand-700 hover:underline">{u.bagId}</Link></Td>
                  <Td>{bloodGroupLabel(u.bloodGroup)}</Td>
                  <Td>{COMPONENT_SHORT_LABEL[u.component]}</Td>
                  <Td className="whitespace-nowrap">{formatDisplayDate(u.collectedAt, tz)}</Td>
                  <Td className="whitespace-nowrap">{formatBusinessDate(expiryBusinessDate(u.expiresAt, tz))}</Td>
                  <Td>{u.volumeMl ? `${u.volumeMl} ml` : "—"}</Td>
                  <Td><UnitStatusBadge status={u.status} /></Td>
                  <Td><Link href={`/admin/donations/${u.donation.id}`} className="font-mono text-xs hover:underline">{u.donation.reference}</Link></Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
        <Pagination page={units.page} pageSize={units.pageSize} total={units.total} basePath="/admin/inventory" params={params} />
      </Card>
    </>
  );
}
