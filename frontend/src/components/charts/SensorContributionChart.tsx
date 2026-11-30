import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { fmtInt, fmtNum, fmtPct } from "../../lib/format";
import { useChartColors } from "../../hooks/useChartColors";
import { useReducedMotion } from "../../hooks/useReducedMotion";
import { TooltipCard } from "./ChartTooltip";

export interface ContributionDatum { feature: string; value: number; detail?: string }

/**
 * Horizontal ranking of sensors by a contribution metric returned (or aggregated) from the API.
 * `format` decides how values are printed: counts, shares (0–1) or raw squared errors.
 */
export function SensorContributionChart({ data, valueLabel, format = "number", highlightTop = 1 }: {
  data: ContributionDatum[]; valueLabel: string; format?: "count" | "share" | "number"; highlightTop?: number;
}) {
  const colors = useChartColors();
  const reduced = useReducedMotion();
  const fmt = (v: number) => (format === "count" ? fmtInt(v) : format === "share" ? fmtPct(v) : fmtNum(v));
  const height = Math.max(120, data.length * 30 + 36);
  const top = data.length ? Math.max(...data.map((d) => d.value)) : 0;
  const summary = `${valueLabel} ranking: ${data.slice(0, 5).map((d) => `${d.feature} ${fmt(d.value)}`).join("; ")}.`;
  return (
    <figure aria-label={summary} className="w-full">
      <figcaption className="sr-only">{summary}</figcaption>
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 0, right: 48, bottom: 18, left: 0 }} barCategoryGap={7}>
            <CartesianGrid strokeDasharray="2 4" horizontal={false} />
            <XAxis type="number" tickLine={false} axisLine={false} stroke={colors.grid} allowDecimals={format !== "count"}
              tickFormatter={(v: number) => (format === "share" ? fmtPct(v, 0) : format === "count" ? fmtInt(v) : fmtNum(v, 3))}
              label={{ value: valueLabel, position: "insideBottom", offset: -10, fill: colors.faint, fontSize: 11 }} />
            <YAxis type="category" dataKey="feature" width={72} tickLine={false} axisLine={false} stroke={colors.grid} interval={0}
              tick={{ fill: colors.muted, fontSize: 11, fontFamily: "IBM Plex Mono, monospace" }} />
            <Tooltip cursor={{ fill: colors.grid, fillOpacity: 0.3 }} isAnimationActive={false} content={({ active, payload }) => {
              const d = active && payload && payload.length ? (payload[0].payload as ContributionDatum) : null;
              return d ? <TooltipCard title={d.feature} rows={[{ label: valueLabel, value: fmt(d.value) }]}
                footer={d.detail ? <span className="text-2xs text-ink-muted">{d.detail}</span> : undefined} /> : null;
            }} />
            <Bar dataKey="value" name={valueLabel} radius={[0, 4, 4, 0]} isAnimationActive={!reduced} maxBarSize={14}>
              {/* The leading contributor(s) use the data colour; the rest stay neutral. Not a state colour. */}
              {data.map((d, i) => {
                const lead = highlightTop > 0 && (i < highlightTop || d.value === top);
                return <Cell key={d.feature} fill={lead ? colors.accent : colors.faint} fillOpacity={lead ? 0.95 : 0.45} />;
              })}
              <LabelList dataKey="value" position="right" offset={6} formatter={(v: number) => fmt(v)}
                style={{ fill: colors.muted, fontSize: 11, fontVariantNumeric: "tabular-nums" }} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}
