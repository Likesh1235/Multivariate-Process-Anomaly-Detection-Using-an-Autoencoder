import { useMemo, useState } from "react";
import {
  Brush, CartesianGrid, ComposedChart, Line, ReferenceArea, ReferenceLine, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis,
} from "recharts";
import type { TimelinePoint } from "../../lib/chartData";
import { fmtDateTime, fmtInt, fmtNum, fmtPct, fmtRatio } from "../../lib/format";
import { useChartColors } from "../../hooks/useChartColors";
import { useReducedMotion } from "../../hooks/useReducedMotion";
import { TooltipCard } from "./ChartTooltip";
import { AnomalyBadge } from "../ui/primitives";
import { Tabs } from "../ui/Tabs";

export interface ReconstructionErrorChartProps {
  points: TimelinePoint[];
  xAxisLabel: string;
  title: string;
  height?: number;
  showBrush?: boolean;
  timestampsAreDates?: boolean;
  /** Show the axis-scale control (focused / full range / log). Default true. */
  scaleControl?: boolean;
}

type Scale = "focus" | "full" | "log";
interface Row extends TimelinePoint { plot: number; normalDot: number | null; anomalyDot: number | null; offDot: number | null; offScale: boolean }

/** A score this many times the threshold (or more) is treated as an outlier that would flatten the axis. */
const OUTLIER_FACTOR = 8;

/** Upper bound of the focused view: every non-outlier point fits, and the threshold sits well inside the plot. */
export function focusedMax(points: TimelinePoint[], threshold: number): number {
  const regular = points.filter((p) => p.error <= threshold * OUTLIER_FACTOR).map((p) => p.error);
  const top = regular.length ? Math.max(...regular) : threshold;
  return Math.max(threshold * 1.6, top * 1.12);
}

/**
 * Reconstruction error per record with the calibrated threshold, anomaly markers and an outlier-aware axis.
 * Values are never altered: in the focused view, points above the axis range are drawn at the top edge as
 * triangles and the tooltip and caption give their true value.
 */
export function ReconstructionErrorChart({
  points, xAxisLabel, title, height = 300, showBrush, timestampsAreDates, scaleControl = true,
}: ReconstructionErrorChartProps) {
  const colors = useChartColors();
  const reduced = useReducedMotion();
  const labelByN = useMemo(() => new Map(points.map((p) => [p.n, p.xLabel])), [points]);
  const uniformThreshold = points.length > 0 && points.every((p) => p.threshold === points[0].threshold) ? points[0].threshold : null;
  const refThreshold = uniformThreshold ?? (points.length ? Math.max(...points.map((p) => p.threshold)) : 0);
  const cap = useMemo(() => focusedMax(points, refThreshold), [points, refThreshold]);
  const maxError = points.reduce((m, p) => Math.max(m, p.error), 0);
  const hasOutliers = maxError > cap;
  const canLog = points.length > 0 && points.every((p) => p.error > 0 && p.threshold > 0);
  const [choice, setChoice] = useState<Scale | null>(null);
  const scale: Scale = choice === "log" && !canLog ? "full" : choice ?? (hasOutliers ? "focus" : "full");
  const focus = scale === "focus" && hasOutliers;

  const rows: Row[] = useMemo(() => points.map((p) => {
    const off = focus && p.error > cap;
    const plot = off ? cap : p.error;
    return {
      ...p, plot, offScale: off,
      normalDot: !p.isAnomaly && !off ? plot : null,
      anomalyDot: p.isAnomaly && !off ? plot : null,
      offDot: off ? cap : null,
    };
  }), [points, focus, cap]);

  const anomalies = points.filter((p) => p.isAnomaly).length;
  const offCount = rows.filter((r) => r.offScale).length;
  const summary = `${title}: ${fmtInt(points.length)} records, ${fmtInt(anomalies)} above the calibrated threshold`
    + `${uniformThreshold !== null ? ` ${fmtNum(uniformThreshold)}` : ""}${points.length ? `, largest error ${fmtNum(maxError)}` : ""}.`;
  const yTop = scale === "log" ? undefined : focus ? cap : Math.max(maxError, refThreshold) * 1.08;
  const showDots = points.length <= 150;

  const scaleItems = hasOutliers
    ? [{ id: "focus" as const, label: "Focused" }, { id: "full" as const, label: "Full range" }, ...(canLog ? [{ id: "log" as const, label: "Log" }] : [])]
    : [{ id: "full" as const, label: "Linear" }, ...(canLog ? [{ id: "log" as const, label: "Log" }] : [])];

  return (
    <figure className="w-full" aria-label={summary}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-muted" aria-label="Legend">
          <li className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded bg-accent" aria-hidden />Reconstruction error</li>
          <li className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-ok" aria-hidden />Normal</li>
          <li className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-danger" aria-hidden />Anomaly</li>
          <li className="flex items-center gap-1.5"><span className="w-4 border-t border-dashed border-warn" aria-hidden />Calibrated threshold{uniformThreshold !== null && <span className="tabular text-ink">{fmtNum(uniformThreshold)}</span>}</li>
          {focus && offCount > 0 && <li className="flex items-center gap-1.5"><Triangle color={colors.danger} />Above axis range</li>}
        </ul>
        {scaleControl && points.length > 0 && scaleItems.length > 1 && (
          <Tabs idPrefix={`scale-${title.replace(/\W+/g, "-")}`} label="Y-axis scale" value={scale} onChange={setChoice} items={scaleItems} />
        )}
      </div>
      <div style={{ height }} className="w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={{ top: 12, right: 12, bottom: 22, left: 4 }}>
            <CartesianGrid strokeDasharray="2 4" vertical={false} />
            <XAxis dataKey="n" type="number" domain={["dataMin", "dataMax"]} allowDecimals={false} tickLine={false} axisLine={false}
              stroke={colors.grid} minTickGap={24} tickFormatter={(n: number) => {
                const l = labelByN.get(n) ?? String(n);
                return timestampsAreDates ? fmtDateTime(l).split(",").slice(-1)[0].trim() : l;
              }}
              label={{ value: xAxisLabel, position: "insideBottom", offset: -14, fill: colors.faint, fontSize: 11 }} />
            <YAxis scale={scale === "log" ? "log" : "linear"} domain={scale === "log" ? ["auto", "auto"] : [0, yTop ?? "auto"]}
              allowDataOverflow tickFormatter={(v: number) => fmtNum(v, 3)} width={56} tickLine={false} axisLine={false} stroke={colors.grid}
              label={{ value: scale === "log" ? "Error (log scale)" : "Reconstruction error", angle: -90, position: "insideLeft", offset: 8, fill: colors.faint, fontSize: 11 }} />
            <Tooltip cursor={{ stroke: colors.faint, strokeDasharray: "3 3" }} isAnimationActive={false} content={({ active, payload }) => {
              const p = active && payload && payload.length ? (payload[0].payload as Row) : null;
              if (!p) return null;
              return (
                <TooltipCard title={p.predictionId !== null ? `Record #${p.predictionId}` : p.sampleLabel} footer={
                  <div className="flex items-center justify-between gap-3"><AnomalyBadge isAnomaly={p.isAnomaly} />
                    {p.offScale && <span className="text-2xs text-ink-faint">drawn at top edge</span>}</div>
                } rows={[
                  ...(p.predictionId !== null && p.sampleLabel !== `record #${p.predictionId}` ? [{ label: "Sample", value: p.sampleLabel }] : []),
                  ...(p.timestamp ? [{ label: "Time", value: timestampsAreDates ? fmtDateTime(p.timestamp) : p.timestamp }] : [{ label: "Position", value: p.xLabel }]),
                  { label: "Reconstruction error", value: fmtNum(p.error), color: colors.accent },
                  { label: "Threshold", value: fmtNum(p.threshold), color: colors.warn },
                  { label: "Error / threshold", value: fmtRatio(p.ratio) },
                ]} />
              );
            }} />
            {uniformThreshold !== null && scale !== "log" && (
              <ReferenceArea y1={uniformThreshold} y2={yTop} fill={colors.danger} fillOpacity={0.045} stroke="none" ifOverflow="hidden" />
            )}
            {uniformThreshold !== null ? (
              <ReferenceLine y={uniformThreshold} stroke={colors.warn} strokeDasharray="5 4" strokeWidth={1.4} ifOverflow="extendDomain" />
            ) : (
              <Line type="stepAfter" dataKey="threshold" name="Calibrated threshold" stroke={colors.warn} strokeWidth={1.4}
                strokeDasharray="5 4" dot={false} isAnimationActive={false} />
            )}
            {/* Straight segments: points are separate samples, so no smoothing is implied between them. */}
            <Line type="linear" dataKey="plot" name="Reconstruction error" stroke={colors.accent} strokeWidth={1.6} strokeOpacity={0.9}
              dot={false} activeDot={{ r: 4, fill: colors.accent, stroke: colors.surface, strokeWidth: 2 }} isAnimationActive={!reduced} />
            {showDots && <Scatter dataKey="normalDot" name="Normal" fill={colors.ok} stroke={colors.surface} strokeWidth={1.5} shape={dot(3)} isAnimationActive={false} />}
            <Scatter dataKey="anomalyDot" name="Anomaly" fill={colors.danger} stroke={colors.surface} strokeWidth={1.5} shape={dot(4.5)} isAnimationActive={false} />
            <Scatter dataKey="offDot" name="Above axis range" fill={colors.danger} shape={triangle} isAnimationActive={false} />
            {showBrush && points.length > 40 && (
              <Brush dataKey="n" height={20} stroke={colors.grid} fill={colors.surface} travellerWidth={8}
                tickFormatter={(n: number) => labelByN.get(n) ?? String(n)} />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="mt-2 text-2xs leading-relaxed text-ink-faint">
        {fmtInt(points.length)} records · {fmtInt(anomalies)} above threshold{points.length ? ` (${fmtPct(anomalies / points.length)})` : ""}
        {points.length ? ` · largest error ${fmtNum(maxError)}` : ""}
        {focus && offCount > 0 ? ` · ${fmtInt(offCount)} record${offCount === 1 ? "" : "s"} above ${fmtNum(cap, 3)} drawn at the top edge (true values in the tooltip; choose Full range or Log to see them on scale)` : ""}
      </figcaption>
    </figure>
  );
}

function Triangle({ color }: { color: string }) {
  return <svg width="10" height="9" viewBox="0 0 10 9" aria-hidden><path d="M5 0 10 9H0z" fill={color} /></svg>;
}

type ShapeProps = { cx?: number; cy?: number; fill?: string; stroke?: string; strokeWidth?: number; payload?: Row };
function dot(r: number) {
  return function DotShape({ cx, cy, fill, stroke, strokeWidth }: ShapeProps) {
    if (cx === undefined || cy === undefined) return <g />;
    return <circle cx={cx} cy={cy} r={r} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />;
  };
}
function triangle({ cx, cy, fill }: ShapeProps) {
  if (cx === undefined || cy === undefined) return <g />;
  return <path d={`M${cx} ${cy - 1}l6 10h-12z`} fill={fill} />;
}
