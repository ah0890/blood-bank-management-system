import type { Metadata } from "next";
import Link from "next/link";
import { ScrollText } from "lucide-react";
import { Card, EmptyState, PageHeader, TableWrap, Td, Th, buttonClass } from "@/components/ui/primitives";
import { Select } from "@/components/ui/form";
import { Pagination, parsePage, str } from "@/components/ui/pagination";
import { requireActorOrRedirect } from "@/server/auth/dal";
import { db } from "@/server/db";
import { getSettings } from "@/server/services/settings";
import { formatDisplayDateTime } from "@/lib/domain/dates";

export const metadata: Metadata = { title: "Audit log" };

const ENTITY_TYPES = ["AdminUser", "Donor", "Donation", "InventoryUnit", "BloodIssuance", "BloodBankSettings"];
const PAGE_SIZE = 25;

const ENTITY_LINK: Record<string, (id: string) => string> = {
  Donor: (id) => `/admin/donors/${id}`,
  Donation: (id) => `/admin/donations/${id}`,
  InventoryUnit: (id) => `/admin/inventory/${id}`,
  BloodIssuance: (id) => `/admin/issuance/${id}`,
};

export default async function AuditPage({ searchParams }: PageProps<"/admin/audit">) {
  await requireActorOrRedirect();
  const sp = await searchParams;
  const page = parsePage(sp.page);
  const entity = str(sp.entity);
  const entityType = entity && ENTITY_TYPES.includes(entity) ? entity : undefined;
  const where = entityType ? { entityType } : {};
  const [settings, total, rows] = await Promise.all([
    getSettings(),
    db.auditLog.count({ where }),
    db.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
  ]);

  return (
    <>
      <PageHeader
        title="Audit log"
        description="Append-only record of sign-ins and every important administrative action. Entries cannot be edited or deleted from the application."
      />
      <Card>
        <form className="flex flex-wrap items-end gap-3 border-b border-line p-4" method="get">
          <div className="space-y-1.5">
            <label htmlFor="entity" className="block text-sm font-medium">Entity type</label>
            <Select id="entity" name="entity" defaultValue={entityType ?? ""} className="w-56">
              <option value="">All</option>
              {ENTITY_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </Select>
          </div>
          <button type="submit" className={buttonClass("secondary")}>Filter</button>
        </form>
        {rows.length === 0 ? (
          <EmptyState icon={<ScrollText className="size-6" aria-hidden />} title="No audit entries yet" />
        ) : (
          <TableWrap label="Audit entries">
            <thead>
              <tr>
                <Th>When</Th>
                <Th>User</Th>
                <Th>Action</Th>
                <Th>Entity</Th>
                <Th>Summary</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const link = r.entityId && ENTITY_LINK[r.entityType]?.(r.entityId);
                return (
                  <tr key={r.id}>
                    <Td className="whitespace-nowrap text-ink-muted">{formatDisplayDateTime(r.createdAt, settings.timezone)}</Td>
                    <Td className="max-w-48 truncate">{r.actorEmail ?? <span className="text-ink-subtle">—</span>}</Td>
                    <Td className="font-mono text-xs">{r.action}</Td>
                    <Td className="whitespace-nowrap">
                      {link ? <Link href={link} className="text-brand-700 hover:underline">{r.entityType}</Link> : r.entityType}
                    </Td>
                    <Td className="min-w-64">{r.summary}</Td>
                  </tr>
                );
              })}
            </tbody>
          </TableWrap>
        )}
        <Pagination page={page} pageSize={PAGE_SIZE} total={total} basePath="/admin/audit" params={{ entity: entityType }} />
      </Card>
    </>
  );
}
