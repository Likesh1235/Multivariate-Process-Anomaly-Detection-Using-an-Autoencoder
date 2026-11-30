/**
 * Typed access to frontend/src/data/research_summary.json, written by scripts/export_research_summary.py
 * from SAVED experiment result files (each source file's SHA-256 is recorded in `sources`).
 * Nothing here is computed from live data; the only derived values are means over families.
 */
import raw from "../data/research_summary.json";

export interface ComparisonRow {
  family: string; detector: string; precision: number | null; recall: number | null; f1: number | null;
  false_positive_rate: number | null; pr_auc: number | null; roc_auc: number | null;
  tp: number; fp: number; fn: number; tn: number; n_positive: number; n: number;
}
export interface DifferenceRow { family: string; metric: string; autoencoder_minus: string; mean: number | null; ci_low: number | null; ci_high: number | null; reading: string }
export interface FamilyRow {
  family: string; description: string; n_events: number; n_injected_rows: number; rows_with_new_violation: number;
  fraction_rows_all_in_range_after: number; fraction_same_rows_all_in_range_before: number;
  rule_flag_rate_injected_rows: number; rule_flag_rate_clean_rows: number;
}
export interface AblationRow { detector: string; recall: number | null; roc_auc: number | null; pr_auc: number | null; false_positive_rate: number | null }
export type RobustnessRow = { sigma: number } & Record<string, number | null>;
export interface SensitivityRow { detector: string; target_fpr: number; clean_eval_false_alarm_rate: number; recall: number; precision: number; mean_event_recall?: number }

export interface ResearchSummary {
  schema_version: number; generated_utc: string; generated_by: string; data_kind: string;
  sources: { key: string; path: string; sha256: string }[];
  dataset: {
    name: string; files: { file: string; rows: number; columns: number; runs: number; samples_per_run: number }[];
    shape_evidence: string; n_features: number; metadata_columns: string[];
    roles: { train_rows: number; validation_rows: number; calibration_rows: number; evaluation_rows: number; evaluation_runs: number; holdout_runs: number };
  };
  model: { architecture: string; threshold: number; threshold_source: string; model_sha256: string;
    training_summary: { epochs_run: number; best_epoch: number; best_val_loss: number; n_parameters: number; stopped_early: boolean } };
  setup: { seed: number; anomaly_rate: number; eval_runs: number; eval_rows: number; target_fpr: number; n_boot?: number };
  comparison: ComparisonRow[];
  differences: DifferenceRow[];
  families: FamilyRow[];
  in_range_source: { limits: string; evaluated_on: string; seed: number; anomaly_rate: number };
  robustness: { windows: RobustnessRow[]; cloud: RobustnessRow[] };
  ablation: { windows: AblationRow[]; cloud: AblationRow[] };
  threshold_sensitivity: SensitivityRow[];
}

export const research = raw as unknown as ResearchSummary;

export const DETECTOR_LABELS: Record<string, string> = {
  rule_check_fixed: "Rule check (fixed limits)",
  rule_check_equal_fpr: "Rule check (equal FPR)",
  rule_check: "Rule check",
  pca: "PCA",
  autoencoder: "Autoencoder",
  saved_autoencoder_v1: "Saved autoencoder (bottleneck 8)",
  base_seed43: "Same config, seed 43",
  base_seed44: "Same config, seed 44",
  bottleneck4: "Bottleneck 4",
  bottleneck16: "Bottleneck 16",
  "denoising_0.2": "Denoising (noise 0.2)",
};
export const detectorLabel = (d: string) => DETECTOR_LABELS[d] ?? d;

/** Mean of a metric over the anomaly families for one detector (null when no finite values exist). */
export function meanOverFamilies(rows: ComparisonRow[], detector: string, metric: keyof ComparisonRow): number | null {
  const vals = rows.filter((r) => r.detector === detector).map((r) => r[metric]).filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
}

/** How many families the bootstrap reading puts in each category, for autoencoder minus `baseline` on `metric`. */
export function readingCounts(diffs: DifferenceRow[], baseline: string, metric = "pr_auc"): Record<string, number> {
  const out: Record<string, number> = {};
  diffs.filter((d) => d.autoencoder_minus === baseline && d.metric === metric).forEach((d) => { out[d.reading] = (out[d.reading] ?? 0) + 1; });
  return out;
}

export function reading(diffs: DifferenceRow[], family: string, baseline: string, metric = "pr_auc"): DifferenceRow | undefined {
  return diffs.find((d) => d.family === family && d.autoencoder_minus === baseline && d.metric === metric);
}
