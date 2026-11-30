#!/usr/bin/env python
"""Threshold-sensitivity and event-level recall study (no retraining, no holdout).

Question: the saved autoencoder has low row-level recall at its 1 % false-alarm operating point. Is that
because of the chosen threshold, and does the autoencoder-vs-PCA ordering change at other thresholds?

What it does (all with data roles that are allowed to be used for this):
  * fits the rule check and PCA on the TRAIN runs and loads the SAVED autoencoder (never retrained, never modified);
  * sets every detector's threshold from CALIBRATION runs only, for several target false-alarm rates;
  * measures row-level recall, precision, F1, false negatives, the realised false-alarm rate on clean EVALUATION
    rows, and EVENT-level recall (an injected event counts as detected when at least one of its rows is flagged);
  * injects the same synthetic anomalies as notebook 04 (same seed, rate and families).
The holdout runs are never loaded. Nothing is tuned on the evaluation runs: the table reports, it does not choose.

Run (from the project folder, after notebooks 01-03 have produced the saved model)::

    python scripts/run_threshold_sensitivity.py            # writes NEW files under outputs/metrics/ (never overwrites)
    python scripts/run_threshold_sensitivity.py --seed 42 --anomaly-rate 0.05

Outputs: outputs/metrics/threshold_sensitivity[.rerun-<time>].csv / .json / .png
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import platform
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

import numpy as np  # noqa: E402
import pandas as pd  # noqa: E402

from production_pulse import get_paths, load_config, setup_logging  # noqa: E402
from production_pulse.anomaly_generation import FAMILIES, AnomalyGenerator, AnomalySpec  # noqa: E402
from production_pulse.autoencoder import AutoencoderDetector, verify_manifest  # noqa: E402
from production_pulse.baselines import PCAReconstructionDetector, SingleFeatureThresholdDetector  # noqa: E402
from production_pulse.evaluation import threshold_for_fpr  # noqa: E402
from production_pulse.paths import safe_output_path  # noqa: E402
from production_pulse.splitting import HOLDOUT_RUNS_PREVIOUSLY_SCORED  # noqa: E402
from production_pulse.workflow import prepare_fault_free_data  # noqa: E402

MODEL_DIR = "outputs/models/autoencoder_v1"
TARGET_FPRS = (0.001, 0.005, 0.01, 0.02, 0.05)


def _confusion(labels: np.ndarray, flagged: np.ndarray) -> dict:
    tp = int(np.sum(flagged & labels))
    fp = int(np.sum(flagged & ~labels))
    fn = int(np.sum(~flagged & labels))
    tn = int(np.sum(~flagged & ~labels))
    precision = tp / (tp + fp) if tp + fp else float("nan")
    recall = tp / (tp + fn) if tp + fn else float("nan")
    f1 = 2 * precision * recall / (precision + recall) if tp and precision == precision and recall == recall else 0.0
    return {"tp": tp, "fp": fp, "fn": fn, "tn": tn, "precision": precision, "recall": recall, "f1": f1}


def _event_recall(event_ids: np.ndarray, flagged: np.ndarray) -> tuple[float, int]:
    in_event = event_ids >= 0
    ids = np.unique(event_ids[in_event])
    if ids.size == 0:
        return float("nan"), 0
    hit = pd.Series(flagged[in_event]).groupby(event_ids[in_event]).any()
    return float(hit.mean()), int(ids.size)


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--seed", type=int, default=None, help="default: config random_seed (42)")
    ap.add_argument("--anomaly-rate", type=float, default=0.05)
    ap.add_argument("--no-plot", action="store_true")
    args = ap.parse_args(argv)

    paths = get_paths()
    config = load_config(root=paths.root)
    setup_logging(config=config, paths=paths)
    seed = config.random_seed if args.seed is None else args.seed

    data = prepare_fault_free_data(paths, config)              # holdout stays locked (include_holdout defaults to False)
    assert "holdout" not in data.features, "holdout must stay locked"
    ae = AutoencoderDetector.load(MODEL_DIR, paths=paths)
    manifest = verify_manifest(paths.root / MODEL_DIR)

    train, calibration = data["train"], data["calibration"]
    rule = SingleFeatureThresholdDetector().fit(train)
    pca = PCAReconstructionDetector(n_components=0.90).fit(train)
    for baseline in (rule, pca):          # detect() needs some threshold; the study overrides it per target FPR below
        baseline.calibrate(calibration, target_fpr=config.evaluation.target_fpr)
    detectors = {"rule_check": rule, "pca": pca, "autoencoder": ae}

    eval_x, eval_meta = data["evaluation"], data.metadata["evaluation"]
    eval_runs = set(eval_meta["simulationRun"].unique().tolist())
    assert not eval_runs & set(data.test_split.runs("calibration")) and not eval_runs & set(data.test_split.runs("holdout"))
    assert not eval_runs & set(HOLDOUT_RUNS_PREVIOUSLY_SCORED)

    # Thresholds: calibration runs only. Scores on clean evaluation rows give the realised false-alarm rate.
    cal_scores = {n: np.asarray(d.score(calibration), dtype=float) for n, d in detectors.items()}
    clean_scores = {n: np.asarray(d.detect(eval_x).scores, dtype=float) for n, d in detectors.items()}
    thresholds = {(n, f): threshold_for_fpr(cal_scores[n], f) for n in detectors for f in TARGET_FPRS}

    gen = AnomalyGenerator().fit(train)
    rows = []
    for family in FAMILIES:
        r = gen.generate(eval_x, AnomalySpec(family, args.anomaly_rate), seed=seed, groups=eval_meta["simulationRun"])
        labels = r.labels.to_numpy().astype(bool)
        event_ids = r.row_info["event_id"].to_numpy()
        for n, d in detectors.items():
            scores = np.asarray(d.detect(r.features).scores, dtype=float)
            for f in TARGET_FPRS:
                t = thresholds[(n, f)]
                flagged = scores > t
                cm = _confusion(labels, flagged)
                ev_recall, n_events = _event_recall(event_ids, flagged)
                rows.append({"family": family, "detector": n, "target_fpr": f, "threshold": t,
                             "clean_eval_false_alarm_rate": float(np.mean(clean_scores[n] > t)),
                             **cm, "event_recall": ev_recall, "n_events": n_events})
        del r
    table = pd.DataFrame(rows)

    pooled = (table.groupby(["detector", "target_fpr"])
              .agg(tp=("tp", "sum"), fp=("fp", "sum"), fn=("fn", "sum"),
                   clean_eval_false_alarm_rate=("clean_eval_false_alarm_rate", "first"),
                   threshold=("threshold", "first"), mean_event_recall=("event_recall", "mean"))
              .reset_index())
    pooled["recall"] = pooled["tp"] / (pooled["tp"] + pooled["fn"])
    pooled["precision"] = pooled["tp"] / (pooled["tp"] + pooled["fp"])

    stamp = dt.datetime.now().strftime("%Y%m%d-%H%M%S")
    base = paths.reports_dir / "threshold_sensitivity"
    suffix = ".rerun-" + stamp if any(base.with_suffix(e).exists() for e in (".csv", ".json", ".png")) else ""
    csv_path = safe_output_path(base.with_name(base.name + suffix + ".csv"), paths, overwrite=False)
    json_path = safe_output_path(base.with_name(base.name + suffix + ".json"), paths, overwrite=False)
    table.to_csv(csv_path, index=False)

    meta = {
        "purpose": "threshold sensitivity and event-level recall; descriptive, not used for model or threshold selection",
        "seed": seed, "anomaly_rate": args.anomaly_rate, "target_fprs": list(TARGET_FPRS),
        "thresholds_from": "calibration-role runs only", "evaluated_on": f"{len(eval_runs)} evaluation-role runs, "
        f"{len(eval_x):,} rows, SYNTHETIC anomalies", "holdout_loaded": False,
        "holdout_runs_previously_scored_excluded": list(HOLDOUT_RUNS_PREVIOUSLY_SCORED),
        "model_dir": MODEL_DIR, "model_sha256": json.loads((paths.root / MODEL_DIR / "metadata.json").read_text(encoding="utf-8"))["model_sha256"],
        "manifest": manifest, "model_retrained": False,
        "versions": {"python": platform.python_version(), "numpy": np.__version__, "pandas": pd.__version__},
        "created_local": stamp, "per_family": table.to_dict(orient="records"), "pooled": pooled.to_dict(orient="records"),
    }
    json_path.write_text(json.dumps(meta, indent=2, default=float), encoding="utf-8")
    print("saved", csv_path.relative_to(paths.root), "and", json_path.relative_to(paths.root))

    if not args.no_plot:
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt

        fig, axes = plt.subplots(2, 3, figsize=(12, 6), sharex=True, sharey=True)
        for ax, family in zip(axes.ravel(), FAMILIES):
            for n, style in (("pca", "s--"), ("autoencoder", "o-"), ("rule_check", "^:")):
                s = table[(table.family == family) & (table.detector == n)].sort_values("target_fpr")
                ax.plot(s["target_fpr"], s["recall"], style, label=n)
            ax.set_xscale("log"); ax.set_title(family, fontsize=9); ax.grid(alpha=0.3)
        for ax in axes[-1]:
            ax.set_xlabel("target false-alarm rate (calibration runs)")
        for ax in axes[:, 0]:
            ax.set_ylabel("row-level recall")
        axes[0, 0].legend(fontsize=8)
        fig.suptitle("Recall vs threshold (synthetic anomalies, evaluation runs; thresholds from calibration runs)", fontsize=10)
        fig.tight_layout()
        png_path = safe_output_path(base.with_name(base.name + suffix + ".png"), paths, overwrite=False)
        fig.savefig(png_path, dpi=130)
        print("saved", png_path.relative_to(paths.root))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
