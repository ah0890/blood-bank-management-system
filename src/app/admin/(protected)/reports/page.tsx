import type { Metadata } from "next";
import Link from "next/link";
import { FileDown, FileSpreadsheet } from "lucide-react";
import { Alert, Card, CardHeader, PageHeader, StatCard, TableWrap, Td, Th, buttonClass } from "@/components/ui/primitives";
import { Input, Select } from "@/components/ui/form";
import { str } from "@/components/ui/pagination";
import { AddedIssuedChart } from "@/components/charts/charts";
import { requireActorOrRedirect } from "@/server/auth/dal";
import { AppError } from "@/server/errors";
import { addedVsIssuedTrend, dailyReport, groupActivity, type ReportRow } from "@/server/services/reports";
import { getSettings } from "@/server/services/settings";
import { BLOOD_GROUPS, bloodGroupLabel, COMPONENTS, COMPONENT_SHORT_LABEL } from "@/lib/domain/blood";
import { formatBusinessDate, formatDisplayDateTime, todayBusinessDate } from "@/lib/domain/dates";

export const metadata: Metadata = { title: "Daily report" };

const COLS: { key: keyof ReportRow; label: string }[] = [
  { key: "opening", label: "Opening" },
  { key: "added", label: "Added" },
  { key: "issued", label: "Issued" },
  { key: "netChange", label: "Net change" },
  { key: "returned", label: "Returned" },
  { key: "expired", label: "Expired" },
  { key: "discarded", label: "Discarded" },
  { key: "closing", label: "Closing" },
];

function ReportTable({ label, rows, total }: { label: string; rows: [string, ReportRow][]; total: ReportRow }) {
  return (
    <TableWrap label={label}>
      <thead>
        <tr>
          <Th />
          {COLS.map((c) => <Th key={c.key} className="text-right">{c.label}</Th>)}
        </tr>
      </thead>
      <tbody>
        {rows.map(([name, r]) => (
          <tr key={name}>
            <th scope="row" className="border-b border-line px-4 py-3 text-left font-medium text-ink">{name}</th>
            {COLS.map((c) => (
              <Td key={c.key} className={`text-right tabular-nums ${c.key === "closing" ? "font-semibold" : ""}`}>
                {c.key === "netChange" && r[c.key] > 0 ? `+${r[c.key]}` : r[c.key]}
              </Td>
            ))}
          </tr>
        ))}
        <tr className="bg-canvas/60">
          <th scope="row" className="border-b border-line px-4 py-3 text-left font-semibold text-ink">Total</th>
          {COLS.map((c) => (
            <Td key={c.key} className="text-right font-semibold tabular-nums">{c.key === "netChange" && total[c.key] > 0 ? `+${total[c.key]}` : total[c.key]}</Td>
          ))}
        </tr>
      </tbody>
    </TableWrap>
  );
}

export default async function ReportsPage({ searchParams }: PageProps<"/admin/reports">) {
  await requireActorOrRedirect();
  const sp = await searchParams;
  const settings = await getSettings();
  const tz = settings.timezone;
  const today = todayBusinessDate(tz);
  const component = str(sp.component);

  let report;
  let error: string | null = null;
  try {
    report = await dailyReport(str(sp.date), component);
  } catch (e) {
    if (!(e instanceof AppError)) throw e;
    error = e.message;
    report = await dailyReport(undefined, component);
  }
  const [trend7, trend30, groups] = await Promise.all([
    addedVsIssuedTrend(report.date, 7, report.component),
    addedVsIssuedTrend(report.date, 30, report.component),
    groupActivity(report.date, 30, report.component),
  ]);
  const t = report.totals;
  const exportQuery = new URLSearchParams({ date: report.date, ...(report.component ? { component: report.component } : {}) }).toString();
  const reconciles = t.opening + t.added - t.issued + t.returned - t.expired - t.discarded === t.closing;

  return (
    <>
      <PageHeader
        title="Daily report"
        description={`Business day boundaries use the ${tz} timezone. Figures are computed from the inventory ledger, so past days remain accurate.`}
        actions={
          <>
            <a href={`/api/admin/reports/daily?format=csv&${exportQuery}`} className={buttonClass("secondary")}>
              <FileSpreadsheet className="size-4" aria-hidden /> Export CSV
            </a>
            <a href={`/api/admin/reports/daily?format=pdf&${exportQuery}`} className={buttonClass("secondary")}>
              <FileDown className="size-4" aria-hidden /> Export PDF
            </a>
          </>
        }
      />
      {error ? <Alert tone="danger" className="mb-4">{error} Showing today instead.</Alert> : null}

      <Card className="mb-6">
        <form method="get" className="flex flex-wrap items-end gap-3 p-4" aria-label="Report filters">
          <div className="space-y-1.5">
            <label htmlFor="date" className="block text-sm font-medium">Report date</label>
            <Input id="date" name="date" type="date" max={today} defaultValue={report.date} className="w-44" />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="component" className="block text-sm font-medium">Component</label>
            <Select id="component" name="component" defaultValue={report.component ?? ""} className="w-48">
              <option value="">All components</option>
              {COMPONENTS.map((c) => <option key={c} value={c}>{COMPONENT_SHORT_LABEL[c]}</option>)}
            </Select>
          </div>
          <button type="submit" className={buttonClass("primary")}>Show report</button>
          {report.date !== today || report.component ? <Link href="/admin/reports" className={buttonClass("ghost")}>Today</Link> : null}
          <p className="ml-auto text-xs text-ink-subtle">
            {formatBusinessDate(report.date)}
            {report.isToday ? " (today — closing stock is as of now)" : ""} · generated {formatDisplayDateTime(report.generatedAt, tz)}
          </p>
        </form>
      </Card>

      <section aria-label="Summary" className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        <StatCard label="Opening stock" value={t.opening} />
        <StatCard label="Units added" value={t.added} tone="info" />
        <StatCard label="Units issued" value={t.issued} tone="brand" />
        <StatCard label="Net change" value={t.netChange > 0 ? `+${t.netChange}` : t.netChange} hint="added − issued" />
        <StatCard label="Expired" value={t.expired} tone={t.expired ? "warning" : "neutral"} />
        <StatCard label="Discarded" value={t.discarded} tone={t.discarded ? "warning" : "neutral"} />
        <StatCard label="Closing stock" value={t.closing} tone="success" />
      </section>
      {!reconciles ? <Alert tone="danger" className="mb-4">Ledger totals do not reconcile — please contact the system administrator.</Alert> : null}

      <Card className="mb-6">
        <CardHeader title="By blood group" description="Closing = opening + added − issued + returned − expired − discarded." />
        <ReportTable label="Daily report by blood group" rows={BLOOD_GROUPS.map((g) => [bloodGroupLabel(g), report.byGroup[g]])} total={t} />
      </Card>
      {!report.component ? (
        <Card className="mb-6">
          <CardHeader title="By component" />
          <ReportTable label="Daily report by component" rows={COMPONENTS.map((c) => [COMPONENT_SHORT_LABEL[c], report.byComponent[c]])} total={t} />
        </Card>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Last 7 days" description="Units added vs issued per day" />
          <div className="p-4"><AddedIssuedChart label="Units added vs issued, last 7 days" data={trend7.map((p) => ({ label: formatBusinessDate(p.date).slice(0, 6), added: p.added, issued: p.issued }))} /></div>
        </Card>
        <Card>
          <CardHeader title="Last 30 days" description="Units added vs issued per day" />
          <div className="p-4"><AddedIssuedChart label="Units added vs issued, last 30 days" data={trend30.map((p) => ({ label: formatBusinessDate(p.date).slice(0, 6), added: p.added, issued: p.issued }))} /></div>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="Blood-group activity" description="Units added vs issued by blood group, last 30 days" />
          <div className="p-4"><AddedIssuedChart label="Blood-group activity, last 30 days" data={groups.map((g) => ({ label: bloodGroupLabel(g.bloodGroup), added: g.added, issued: g.issued }))} /></div>
        </Card>
      </div>
    </>
  );
}
