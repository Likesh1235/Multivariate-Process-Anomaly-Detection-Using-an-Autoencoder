import clsx from "clsx";
import { fmtPct } from "../../lib/format";
import { detectorLabel, type DetectorSummary } from "../../lib/evaluationSummary";

/**
 * Compact ranked list: share of injected anomalous rows each detector flagged at its saved operating point,
 * with the clean false-alarm rate next to it so the two are always read together. Bars are decorative; the
 * values are in the text.
 */
export function DetectorSummaryList({ rows, families, compact }: { rows: DetectorSummary[]; families: number; compact?: boolean }) {
  if (!rows.length) return null;
  const max = Math.max(...rows.map((r) => r.recall), 1e-9);
  const pooled = rows.every((r) => r.recallBasis === "pooled");
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-3 text-2xs uppercase tracking-[0.06em] text-ink-faint">
        <span>Detector</span>
        <span className="flex gap-4 whitespace-nowrap"><span>Anomalies flagged</span><span className="w-[5.75rem] text-right">False alarms</span></span>
      </div>
      <ul className={clsx("divide-y divide-line/60", compact ? "text-xs" : "text-[0.8125rem]")} aria-label="Detection summary per detector">
        {rows.map((r) => {
          const ae = r.detector === "autoencoder";
          return (
            <li key={r.detector} className="py-2">
              <div className="flex items-baseline justify-between gap-3">
                <span className={clsx("min-w-0 truncate", ae ? "font-medium text-ink" : "text-ink-muted")} title={r.detector}>{detectorLabel(r.detector)}</span>
                <span className="flex shrink-0 gap-4 tabular">
                  <span className={clsx(ae ? "font-semibold text-ink" : "text-ink")}>{fmtPct(r.recall)}</span>
                  <span className="w-[5.75rem] text-right text-ink-muted">{r.cleanFpr === null ? "—" : fmtPct(r.cleanFpr, 2)}</span>
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-3" aria-hidden>
                <div className={clsx("h-full rounded-full", ae ? "bg-accent" : "bg-ink-faint/45")} style={{ width: `${Math.max(1.5, (r.recall / max) * 100)}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-2.5 text-2xs leading-relaxed text-ink-faint">
        {pooled ? "Flagged anomalous rows ÷ all injected anomalous rows" : "Mean of the per-family recall values"}
        {families > 0 ? ` over ${families} synthetic anomaly famil${families === 1 ? "y" : "ies"}` : " over the saved comparison rows (synthetic anomalies)"}, at each detector's saved threshold. False alarms: share of clean evaluation rows flagged.
        Compare recall only between detectors with similar false-alarm rates.
      </p>
    </div>
  );
}
