"use client";

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

/*
 * Chart tokens (validated with the dataviz palette validator, light mode, white surface):
 * categorical slot 1 = blue, slot 2 = orange — fixed order, never cycled. Orange is < 3:1 on white,
 * so every chart ships a data-table view and a legend (identity is never colour-alone).
 */
export const SERIES = { added: "#257de0", issued: "#f47230" } as const;
const SINGLE = "#931c40"; // single-series charts use the brand ink (one series → no legend)
const INK_2 = "#666666";
const GRID = "#e7e7e7";
const AXIS = "#c2c2c2";

const axisProps = {
  tick: { fill: INK_2, fontSize: 12 },
  tickLine: false,
  axisLine: { stroke: AXIS },
} as const;

function TooltipBox({ active, payload, label }: { active?: boolean; payload?: { name?: string; value?: number; color?: string }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-md border border-line bg-surface px-3 py-2 text-xs shadow-[var(--shadow-raised)]">
      <p className="mb-1 font-semibold text-ink">{label}</p>
      {payload.map((p) => (
        <p key={p.name} className="flex items-center gap-2 text-ink">
          <span className="inline-block size-2.5 rounded-sm" style={{ background: p.color }} aria-hidden />
          <span className="text-ink-muted">{p.name}</span>
          <span className="ml-auto font-medium tabular-nums">{p.value}</span>
        </p>
      ))}
    </div>
  );
}

function DataTable({ caption, columns, rows }: { caption: string; columns: string[]; rows: (string | number)[][] }) {
  return (
    <details className="mt-2 text-sm">
      <summary className="cursor-pointer text-xs font-medium text-ink-subtle hover:text-ink">Show data table</summary>
      <div className="mt-2 max-h-64 overflow-auto">
        <table className="w-full text-left text-xs">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>{columns.map((c) => <th key={c} scope="col" className="border-b border-line px-2 py-1 font-semibold text-ink-subtle">{c}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>{r.map((v, j) => <td key={j} className="border-b border-line px-2 py-1 tabular-nums">{v}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function Empty({ height }: { height: number }) {
  return (
    <div className="grid place-items-center rounded-md bg-canvas/60 text-sm text-ink-subtle" style={{ height }}>
      No activity in this period.
    </div>
  );
}

/** Grouped bars: units added vs issued per category (day or blood group). */
export function AddedIssuedChart({
  data,
  label,
  height = 260,
}: {
  data: { label: string; added: number; issued: number }[];
  label: string;
  height?: number;
}) {
  const total = data.reduce((a, d) => a + d.added + d.issued, 0);
  return (
    <figure aria-label={label}>
      {total === 0 ? (
        <Empty height={height} />
      ) : (
        <div style={{ height }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} barGap={2} barCategoryGap="22%" margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
              <CartesianGrid vertical={false} stroke={GRID} />
              <XAxis dataKey="label" {...axisProps} interval="preserveStartEnd" minTickGap={12} />
              <YAxis allowDecimals={false} {...axisProps} axisLine={false} />
              <Tooltip content={<TooltipBox />} cursor={{ fill: "rgba(0,0,0,0.04)" }} />
              <Legend verticalAlign="top" align="right" height={28} iconType="square" iconSize={10} formatter={(v) => <span style={{ color: INK_2, fontSize: 12 }}>{v}</span>} />
              <Bar dataKey="added" name="Units added" fill={SERIES.added} radius={[4, 4, 0, 0]} maxBarSize={28} />
              <Bar dataKey="issued" name="Units issued" fill={SERIES.issued} radius={[4, 4, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
      <DataTable caption={label} columns={["", "Added", "Issued"]} rows={data.map((d) => [d.label, d.added, d.issued])} />
    </figure>
  );
}

/** Single-series bars (e.g. available units per blood group). The card title names the series. */
export function SingleBarChart({ data, label, valueName, height = 240 }: { data: { label: string; value: number }[]; label: string; valueName: string; height?: number }) {
  const total = data.reduce((a, d) => a + d.value, 0);
  return (
    <figure aria-label={label}>
      {total === 0 ? (
        <Empty height={height} />
      ) : (
        <div style={{ height }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} barCategoryGap="28%" margin={{ top: 16, right: 8, bottom: 0, left: -16 }}>
              <CartesianGrid vertical={false} stroke={GRID} />
              <XAxis dataKey="label" {...axisProps} />
              <YAxis allowDecimals={false} {...axisProps} axisLine={false} />
              <Tooltip content={<TooltipBox />} cursor={{ fill: "rgba(0,0,0,0.04)" }} />
              <Bar dataKey="value" name={valueName} fill={SINGLE} radius={[4, 4, 0, 0]} maxBarSize={36} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
      <DataTable caption={label} columns={["", valueName]} rows={data.map((d) => [d.label, d.value])} />
    </figure>
  );
}
