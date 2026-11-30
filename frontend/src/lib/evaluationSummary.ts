/**
 * Read-only summaries of a saved evaluation report (GET /metrics). Every number is computed from fields the
 * report actually contains; when a field is missing the summary says so instead of estimating it.
 */

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Display names for the detector keys written by notebooks 03/04; unknown keys are shown unchanged. */
export const DETECTOR_LABELS: Record<string, string> = {
  rule_check_fixed: "Rule check (fixed limits)",
  rule_check_equal_fpr: "Rule check (equal FPR)",
  rule_check: "Rule check",
  pca: "PCA",
  autoencoder: "Autoencoder",
};
export const detectorLabel = (key: string): string => DETECTOR_LABELS[key] ?? key;

export interface DetectorSummary {
  detector: string;
  /** Flagged anomalous rows / all anomalous rows, summed over the families (TP / (TP + FN)). */
  recall: number;
  /** "pooled" when TP and FN counts were saved for every family, otherwise the mean of the per-family recall values. */
  recallBasis: "pooled" | "mean";
  families: number;
  /** False-alarm rate on clean evaluation rows when the report saved it per detector; null otherwise. */
  cleanFpr: number | null;
  threshold: number | null;
}

/**
 * One row per detector from `metrics.detector_comparison` (rows of family × detector), in the order the
 * detectors first appear. Returns [] when the report has no comparison table.
 */
export function summariseDetectors(metrics: Rec): DetectorSummary[] {
  const rows = Array.isArray(metrics.detector_comparison) ? metrics.detector_comparison.filter(isRec) : [];
  const clean = Array.isArray(metrics.clean_false_alarm_by_detector) ? metrics.clean_false_alarm_by_detector.filter(isRec) : [];
  const order: string[] = [];
  const byDetector = new Map<string, Rec[]>();
  for (const r of rows) {
    const d = typeof r.detector === "string" ? r.detector : null;
    if (!d) continue;
    if (!byDetector.has(d)) { byDetector.set(d, []); order.push(d); }
    byDetector.get(d)!.push(r);
  }
  const out: DetectorSummary[] = [];
  for (const d of order) {
    const list = byDetector.get(d)!;
    const counts = list.map((r) => [num(r.tp), num(r.fn)] as const);
    const pooled = counts.every(([tp, fn]) => tp !== null && fn !== null);
    let recall: number | null = null;
    if (pooled) {
      const tp = counts.reduce((s, [t]) => s + (t as number), 0);
      const pos = counts.reduce((s, [t, f]) => s + (t as number) + (f as number), 0);
      recall = pos > 0 ? tp / pos : null;
    } else {
      const vals = list.map((r) => num(r.recall)).filter((v): v is number => v !== null);
      recall = vals.length === list.length && vals.length > 0 ? vals.reduce((s, v) => s + v, 0) / vals.length : null;
    }
    if (recall === null) continue;
    const c = clean.find((r) => r.detector === d);
    out.push({
      detector: d, recall, recallBasis: pooled ? "pooled" : "mean", families: list.length,
      cleanFpr: c ? num(c.clean_false_alarm_rate) : null, threshold: c ? num(c.threshold) : null,
    });
  }
  return out;
}

export interface CleanFprRow { detector: string; threshold: number | null; rate: number; perRunMin: number | null; perRunMedian: number | null; perRunMax: number | null }

/** `metrics.clean_false_alarm_by_detector` as typed rows (empty when absent). */
export function cleanFalseAlarmRows(metrics: Rec): CleanFprRow[] {
  const rows = Array.isArray(metrics.clean_false_alarm_by_detector) ? metrics.clean_false_alarm_by_detector.filter(isRec) : [];
  return rows.flatMap((r) => {
    const rate = num(r.clean_false_alarm_rate);
    if (typeof r.detector !== "string" || rate === null) return [];
    return [{ detector: r.detector, threshold: num(r.threshold), rate,
      perRunMin: num(r.per_run_min), perRunMedian: num(r.per_run_median), perRunMax: num(r.per_run_max) }];
  });
}

/** Anomaly families in the comparison table (for captions). */
export function comparisonFamilies(metrics: Rec): string[] {
  const rows = Array.isArray(metrics.detector_comparison) ? metrics.detector_comparison.filter(isRec) : [];
  return [...new Set(rows.map((r) => (typeof r.family === "string" ? r.family : null)).filter((f): f is string => f !== null))];
}

/**
 * Detectors whose clean false-alarm rate is far (more than 1.5×) from the median of all detectors: their recall
 * is not directly comparable with the others. Computed from the report; empty when rates are missing.
 */
export function offOperatingPoint(rows: DetectorSummary[]): DetectorSummary[] {
  const rates = rows.map((r) => r.cleanFpr).filter((v): v is number => v !== null).sort((a, b) => a - b);
  if (rates.length < 2) return [];
  const mid = rates.length % 2 ? rates[(rates.length - 1) / 2] : (rates[rates.length / 2 - 1] + rates[rates.length / 2]) / 2;
  if (mid <= 0) return [];
  return rows.filter((r) => r.cleanFpr !== null && (r.cleanFpr > mid * 1.5 || r.cleanFpr < mid / 1.5));
}
