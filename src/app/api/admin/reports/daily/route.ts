import { type NextRequest } from "next/server";
import { getCurrentActor } from "@/server/auth/dal";
import { AppError } from "@/server/errors";
import { addedVsIssuedTrend, dailyReport } from "@/server/services/reports";
import { reportCsv, reportPdf } from "@/server/services/report-export";
import { writeAudit } from "@/server/audit";
import { db } from "@/server/db";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "private, no-store" };

/** GET /api/admin/reports/daily?format=csv|pdf&date=YYYY-MM-DD&component=… — authenticated staff only. */
export async function GET(request: NextRequest) {
  const actor = await getCurrentActor();
  if (!actor) return Response.json({ error: "Authentication required." }, { status: 401, headers: noStore });

  const sp = request.nextUrl.searchParams;
  const format = sp.get("format");
  if (format !== "csv" && format !== "pdf") return Response.json({ error: "format must be csv or pdf." }, { status: 400, headers: noStore });

  try {
    const report = await dailyReport(sp.get("date") ?? undefined, sp.get("component") ?? undefined);
    const suffix = report.component ? `-${report.component.toLowerCase()}` : "";
    await writeAudit(db, actor, { action: `report.export_${format}`, entityType: "Report", entityId: report.date, summary: `Exported daily report ${report.date}${suffix} as ${format.toUpperCase()}` });
    if (format === "csv") {
      return new Response(reportCsv(report), {
        headers: { ...noStore, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="daily-report-${report.date}${suffix}.csv"` },
      });
    }
    const pdf = await reportPdf(report, await addedVsIssuedTrend(report.date, 7, report.component));
    return new Response(new Uint8Array(pdf), {
      headers: { ...noStore, "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="daily-report-${report.date}${suffix}.pdf"` },
    });
  } catch (e) {
    if (e instanceof AppError) return Response.json({ error: e.message }, { status: 400, headers: noStore });
    console.error("[report export failed]", e instanceof Error ? e.message : e);
    return Response.json({ error: "The export could not be generated. Please try again." }, { status: 500, headers: noStore });
  }
}
