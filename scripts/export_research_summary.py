#!/usr/bin/env python
"""Export the saved experiment results into one JSON file for the dashboard's "Research" page.

The dashboard must never show invented numbers. This script copies values ONLY from saved result files
(it computes nothing new except means over families) and records the SHA-256 of every source file, so
each number on the page can be traced back:

  outputs/metrics/equal_fpr_comparison.csv        notebook 04: rule / PCA / autoencoder at equal 1 % FPR, 350 runs
  outputs/metrics/equal_fpr_differences.csv       notebook 04: run-level bootstrap differences (autoencoder minus baseline)
  outputs/metrics/evaluation_equal_fpr.json       notebook 04: setup, threshold, clean false-alarm rates
  outputs/metrics/in_range_check.json             scripts/verify_in_range.py: no-new-violation evidence
  outputs/metrics/experiments/robustness_*.json   scripts/run_experiments.py robustness
  outputs/metrics/experiments/ablation_*.json     scripts/run_experiments.py ablation
  outputs/metrics/threshold_sensitivity.json      scripts/run_threshold_sensitivity.py
  outputs/models/autoencoder_v1/metadata.json   saved model settings and training summary

Run (from the project folder)::

    python scripts/export_research_summary.py     # writes frontend/src/data/research_summary.json

Re-run it whenever one of those files changes, then rebuild the dashboard.
"""

from __future__ import annotations

import datetime as dt
import hashlib
import json
import math
import sys
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "frontend" / "src" / "data" / "research_summary.json"

SOURCES = {
    "comparison": "outputs/metrics/equal_fpr_comparison.csv",
    "differences": "outputs/metrics/equal_fpr_differences.csv",
    "equal_fpr_report": "outputs/metrics/evaluation_equal_fpr.json",
    "in_range": "outputs/metrics/in_range_check.json",
    "robustness_cloud": "outputs/metrics/experiments/robustness_20261021.json",
    "robustness_windows": "outputs/metrics/experiments/robustness_win01.json",
    "ablation_cloud": "outputs/metrics/experiments/ablation_20261021.json",
    "ablation_windows": "outputs/metrics/experiments/ablation_win01.json",
    "threshold_sensitivity": "outputs/metrics/threshold_sensitivity.json",
    "model_metadata": "outputs/models/autoencoder_v1/metadata.json",
}

FAMILY_TEXT = {
    "coordinated_shift": "Several sensors step up or down together and stay there.",
    "coordinated_drift": "Several sensors drift slowly together, ramping up to the full shift.",
    "short_event": "A brief pulse (2-6 samples) on several sensors at once.",
    "correlation_break": "Sensors that normally move together are made to move in opposite directions.",
    "decoupling": "Partner sensors are replaced with genuine normal values from another time, breaking their link.",
    "minor_component_shift": "A shift along directions the plant almost never moves in; tiny per sensor, large jointly.",
}


def _clean(v):
    """JSON-safe value: NaN/inf become null, numpy types become Python types."""
    if isinstance(v, float) and (math.isnan(v) or math.isinf(v)):
        return None
    if hasattr(v, "item"):
        return _clean(v.item())
    return v


def _records(df: pd.DataFrame, cols: list[str]) -> list[dict]:
    return [{c: _clean(r[c]) for c in cols} for _, r in df[cols].iterrows()]


def _sha(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def build(root: Path = ROOT) -> dict:
    missing = [rel for rel in SOURCES.values() if not (root / rel).is_file()]
    if missing:
        raise FileNotFoundError("missing result files (run the experiments first): " + ", ".join(missing))
    load = lambda key: json.loads((root / SOURCES[key]).read_text(encoding="utf-8"))  # noqa: E731

    comp = pd.read_csv(root / SOURCES["comparison"])
    diffs = pd.read_csv(root / SOURCES["differences"])
    rep = load("equal_fpr_report")["metrics"]
    meta = load("model_metadata")
    in_range = load("in_range")
    ts = load("threshold_sensitivity")

    comparison = _records(comp, ["family", "detector", "precision", "recall", "f1", "false_positive_rate",
                                 "pr_auc", "roc_auc", "tp", "fp", "fn", "tn", "n_positive", "n"])
    diff_cols = [c for c in ["family", "metric", "autoencoder_minus", "mean", "ci_low", "ci_high", "reading"] if c in diffs.columns]
    differences = _records(diffs[diffs["metric"].isin(["pr_auc", "recall"])], diff_cols)

    def robustness(key: str) -> list[dict]:
        rows = pd.DataFrame(load(key)["rows"])
        clean = rows[(rows["policy"] == "fixed_clean_threshold") & (rows["family"] == "(clean rows only)")]
        fpr = clean.pivot_table(index="sigma", columns="detector", values="false_positive_rate").reset_index()
        fam = rows[(rows["policy"] == "fixed_clean_threshold") & (rows["family"] != "(clean rows only)")]
        pr = fam.groupby(["sigma", "detector"])["pr_auc"].mean().unstack().add_suffix("_mean_pr_auc").reset_index()
        merged = fpr.merge(pr, on="sigma", how="left")
        return [{k: _clean(v) for k, v in r.items()} for r in merged.to_dict("records")]

    def ablation(key: str) -> list[dict]:
        rows = pd.DataFrame(load(key)["rows"])
        g = rows.groupby("detector")[["recall", "roc_auc", "pr_auc", "false_positive_rate"]].mean().reset_index()
        return _records(g.sort_values("pr_auc", ascending=False), ["detector", "recall", "roc_auc", "pr_auc", "false_positive_rate"])

    pooled = pd.DataFrame(ts["pooled"])
    sensitivity = _records(pooled, [c for c in ["detector", "target_fpr", "clean_eval_false_alarm_rate", "recall",
                                                 "precision", "mean_event_recall"] if c in pooled.columns])

    families = [{"family": r["family"], "description": FAMILY_TEXT.get(r["family"], ""), "n_events": r["n_events"],
                 "n_injected_rows": r["n_injected_rows"], "rows_with_new_violation": r["rows_with_new_violation"],
                 "fraction_rows_all_in_range_after": r["fraction_rows_all_in_range_after"],
                 "fraction_same_rows_all_in_range_before": r["fraction_same_rows_all_in_range_before"],
                 "rule_flag_rate_injected_rows": r["rule_flag_rate_injected_rows"],
                 "rule_flag_rate_clean_rows": r["rule_flag_rate_clean_rows"]} for r in in_range["per_family"]]

    return {
        "schema_version": 1,
        "generated_utc": dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat(),
        "generated_by": "scripts/export_research_summary.py",
        "data_kind": "saved experiment results on SYNTHETIC anomalies injected into fault-free TEP data",
        "sources": [{"key": k, "path": rel, "sha256": _sha(root / rel)} for k, rel in SOURCES.items()],
        "dataset": {
            "name": "Tennessee Eastman Process (TEP), fault-free simulation runs",
            "files": [
                {"file": "TEP_FaultFree_Training.RData", "rows": 250000, "columns": 55, "runs": 500, "samples_per_run": 500},
                {"file": "TEP_FaultFree_Testing.RData", "rows": 480000, "columns": 55, "runs": 500, "samples_per_run": 960},
            ],
            "shape_evidence": "tests/test_real_data.py (Windows, 2026-10-21) and an independent reader in the 2026-10-27 audit",
            "n_features": meta["n_features"],
            "metadata_columns": ["faultNumber", "simulationRun", "sample"],
            "roles": {
                "train_rows": meta["n_fit_rows"], "validation_rows": meta["n_validation_rows"],
                "calibration_rows": meta["n_calibration_rows"], "evaluation_rows": rep["setup"]["eval_rows"],
                "evaluation_runs": rep["setup"]["eval_runs"], "holdout_runs": 50,
            },
        },
        "model": {
            "architecture": "52 -> 32 -> 16 -> 8 -> 16 -> 32 -> 52 (dense, ReLU, linear output)",
            "settings": meta["settings"], "training_summary": meta["training_summary"],
            "threshold": meta["threshold"], "threshold_source": meta["threshold_source"],
            "model_sha256": meta["model_sha256"],
        },
        "setup": rep["setup"],
        "clean_false_alarm_by_detector": rep.get("clean_false_alarm_by_detector"),
        "comparison": comparison,
        "differences": differences,
        "families": families,
        "in_range_source": {k: in_range[k] for k in ("limits", "evaluated_on", "seed", "anomaly_rate")},
        "robustness": {"windows": robustness("robustness_windows"), "cloud": robustness("robustness_cloud")},
        "ablation": {"windows": ablation("ablation_windows"), "cloud": ablation("ablation_cloud")},
        "threshold_sensitivity": sensitivity,
    }


def main() -> int:
    summary = build()
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(summary, indent=1) + "\n", encoding="utf-8")
    print("written:", OUT.relative_to(ROOT), f"({len(summary['comparison'])} comparison rows, {len(summary['sources'])} sources)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
