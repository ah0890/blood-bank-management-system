import "server-only";
import PDFDocument from "pdfkit";
import { BLOOD_GROUPS, bloodGroupLabel, COMPONENTS, COMPONENT_SHORT_LABEL } from "@/lib/domain/blood";
import { formatBusinessDate, formatDisplayDateTime } from "@/lib/domain/dates";
import { toCsv } from "@/lib/domain/text";
import type { DailyReport, ReportRow, TrendPoint } from "./reports";

const HEAD = ["Opening", "Added", "Issued", "Net change", "Returned", "Expired", "Discarded", "Closing"];
const vals = (r: ReportRow) => [r.opening, r.added, r.issued, r.netChange, r.returned, r.expired, r.discarded, r.closing];

/** CSV of the daily report (aggregate figures only — no donor or patient data). */
export function reportCsv(report: DailyReport): string {
  const rows: (string | number)[][] = [
    ["Blood Bank Daily Report"],
    ["Date", report.date],
    ["Timezone", report.timezone],
    ["Component filter", report.component ? COMPONENT_SHORT_LABEL[report.component] : "All components"],
    ["Generated at", formatDisplayDateTime(report.generatedAt, report.timezone)],
    [],
    ["Blood group", ...HEAD],
    ...BLOOD_GROUPS.map((g) => [bloodGroupLabel(g), ...vals(report.byGroup[g])]),
    ["Total", ...vals(report.totals)],
  ];
  if (!report.component) {
    rows.push([], ["Component", ...HEAD], ...COMPONENTS.map((c) => [COMPONENT_SHORT_LABEL[c], ...vals(report.byComponent[c])]));
  }
  return toCsv(rows);
}

const BRAND = "#7a1a39";
const INK = "#161b26";
const MUTED = "#6b7486";
const LINE = "#e4e7ec";

/** One-page A4 PDF: title, date, generation time, summary, group and component tables, 7-day chart. */
export function reportPdf(report: DailyReport, trend7: TrendPoint[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 40, info: { Title: `Daily report ${report.date}`, Author: "Blood Bank Management System" } });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const left = 40;
    const width = doc.page.width - 80;

    doc.fillColor(BRAND).font("Helvetica-Bold").fontSize(18).text("Blood Bank — Daily Report", left, 40);
    doc.fillColor(INK).font("Helvetica").fontSize(10)
      .text(`Report date: ${formatBusinessDate(report.date)} (${report.timezone})${report.isToday ? " — closing stock as of generation time" : ""}`)
      .text(`Component: ${report.component ? COMPONENT_SHORT_LABEL[report.component] : "All components"}`)
      .fillColor(MUTED).text(`Generated: ${formatDisplayDateTime(report.generatedAt, report.timezone)}`);
    doc.moveDown(0.8);

    // Summary boxes
    const t = report.totals;
    const summary: [string, number | string][] = [["Opening", t.opening], ["Added", t.added], ["Issued", t.issued], ["Net change", t.netChange > 0 ? `+${t.netChange}` : t.netChange], ["Expired", t.expired], ["Discarded", t.discarded], ["Closing", t.closing]];
    const boxW = width / summary.length;
    const y0 = doc.y;
    summary.forEach(([label, value], i) => {
      const x = left + i * boxW;
      doc.roundedRect(x + 2, y0, boxW - 4, 44, 4).strokeColor(LINE).stroke();
      doc.fillColor(MUTED).fontSize(8).text(label, x + 8, y0 + 7, { width: boxW - 16 });
      doc.fillColor(INK).font("Helvetica-Bold").fontSize(14).text(String(value), x + 8, y0 + 20, { width: boxW - 16 });
      doc.font("Helvetica");
    });
    doc.y = y0 + 56;

    const table = (title: string, rows: [string, ReportRow][]) => {
      doc.fillColor(INK).font("Helvetica-Bold").fontSize(11).text(title, left, doc.y);
      doc.moveDown(0.3);
      const colW = [70, ...HEAD.map(() => (width - 70) / HEAD.length)];
      const drawRow = (cells: (string | number)[], bold: boolean, shade: boolean) => {
        const y = doc.y;
        if (shade) doc.rect(left, y - 2, width, 15).fill("#f5f6f8");
        let x = left;
        cells.forEach((c, i) => {
          doc.fillColor(bold ? INK : i === 0 ? INK : "#333").font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(9)
            .text(String(c), x + 2, y, { width: colW[i] - 6, align: i === 0 ? "left" : "right" });
          x += colW[i];
        });
        doc.y = y + 15;
      };
      drawRow(["", ...HEAD], true, true);
      rows.forEach(([name, r]) => drawRow([name, ...vals(r).map((v, i) => (i === 3 && v > 0 ? `+${v}` : v))], false, false));
      drawRow(["Total", ...vals(report.totals)], true, true);
      doc.moveDown(0.8);
    };
    table("By blood group", BLOOD_GROUPS.map((g) => [bloodGroupLabel(g), report.byGroup[g]]));
    if (!report.component) table("By component", COMPONENTS.map((c) => [COMPONENT_SHORT_LABEL[c], report.byComponent[c]]));

    // 7-day chart: added (blue) vs issued (orange), grouped bars with labels.
    doc.fillColor(INK).font("Helvetica-Bold").fontSize(11).text("Last 7 days — units added vs issued", left, doc.y);
    const chartTop = doc.y + 18;
    const chartH = 110;
    const max = Math.max(1, ...trend7.flatMap((p) => [p.added, p.issued]));
    const slot = width / trend7.length;
    doc.moveTo(left, chartTop + chartH).lineTo(left + width, chartTop + chartH).strokeColor("#c2c2c2").stroke();
    trend7.forEach((p, i) => {
      const bw = Math.min(16, slot / 3);
      const x = left + i * slot + slot / 2 - bw - 1;
      [[p.added, "#257de0"], [p.issued, "#f47230"]].forEach(([v, color], j) => {
        const h = ((v as number) / max) * (chartH - 14);
        const bx = x + j * (bw + 2);
        if (h > 0) doc.rect(bx, chartTop + chartH - h, bw, h).fill(color as string);
        doc.fillColor(INK).font("Helvetica").fontSize(7).text(String(v), bx - 4, chartTop + chartH - h - 10, { width: bw + 8, align: "center" });
      });
      doc.fillColor(MUTED).fontSize(7).text(formatBusinessDate(p.date).slice(0, 6), left + i * slot, chartTop + chartH + 4, { width: slot, align: "center" });
    });
    const ly = chartTop + chartH + 18;
    doc.rect(left, ly, 8, 8).fill("#257de0");
    doc.fillColor(INK).fontSize(8).text("Units added", left + 12, ly);
    doc.rect(left + 80, ly, 8, 8).fill("#f47230");
    doc.fillColor(INK).fontSize(8).text("Units issued", left + 92, ly);

    doc.fillColor(MUTED).fontSize(7).text(
      "Figures are derived from the inventory ledger. Aggregate data only — contains no donor or patient information.",
      left,
      doc.page.height - 50,
      { width, align: "center" },
    );
    doc.end();
  });
}
