#!/usr/bin/env python
"""Check whether generated anomalies stay within per-feature training ranges.

Question: for every synthetic anomaly family, do the injected rows still look normal to a
single-variable rule check (every sensor inside its own training limits), so that only the
*combination* of sensors is abnormal?

What it does (same data roles and generator settings as notebook 04; no TensorFlow needed):
  * fits the rule-check limits (training quantiles 0.0005 / 0.9995) and the anomaly generator on TRAIN runs only;
  * injects each family into the 350 EVALUATION runs (seed 42, anomaly rate 5 %);
  * for the injected rows, counts:
      - rows where the injection created a NEW limit violation (a value inside its limit before injection
        and outside after) - the generator promises this is zero;
      - rows that are entirely inside the limits after injection, compared with the SAME rows before
        injection (clean data itself sits slightly outside the limits a few % of the time);
      - how often the fixed rule check (threshold 1.0) flags injected rows vs clean rows.
The holdout runs are never loaded. Nothing is tuned. Results are descriptive.

Run (from the project folder)::

    python scripts/verify_in_range.py           # writes outputs/metrics/in_range_check[.rerun-<time>].json (never overwrites)

The JSON summary is written under outputs/metrics/.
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


def in_range_summary(features: pd.DataFrame, clean: pd.DataFrame, labels: np.ndarray,
                     lower: np.ndarray, upper: np.ndarray, rule_flags: np.ndarray) -> dict:
    """Pure function: in-range statistics for the injected (label == True) rows.

    ``features`` are the rows after injection, ``clean`` the same rows before injection (same order).
    ``lower`` / ``upper`` are per-feature limits; ``rule_flags`` the rule-check decision per row.
    """
    labels = np.asarray(labels, dtype=bool)
    if features.shape != clean.shape:
        raise ValueError("features and clean must have the same shape")
    x = features.to_numpy()[labels]
    c = clean.to_numpy()[labels]
    inside_after = (x >= lower) & (x <= upper)
    inside_before = (c >= lower) & (c <= upper)
    new_violation = (~inside_after & inside_before).any(axis=1)
    flags = np.asarray(rule_flags, dtype=bool)
    n_inj = int(labels.sum())
    return {
        "n_injected_rows": n_inj,
        "rows_with_new_violation": int(new_violation.sum()),
        "fraction_rows_all_in_range_after": float(inside_after.all(axis=1).mean()) if n_inj else float("nan"),
        "fraction_same_rows_all_in_range_before": float(inside_before.all(axis=1).mean()) if n_inj else float("nan"),
        "rule_flag_rate_injected_rows": float(flags[labels].mean()) if n_inj else float("nan"),
        "rule_flag_rate_clean_rows": float(flags[~labels].mean()) if (~labels).any() else float("nan"),
    }


def main(argv: list[str] | None = None) -> int:
    from production_pulse import get_paths, load_config, setup_logging
    from production_pulse.anomaly_generation import FAMILIES, AnomalyGenerator, AnomalySpec
    from production_pulse.baselines import SingleFeatureThresholdDetector
    from production_pulse.paths import safe_output_path
    from production_pulse.workflow import prepare_fault_free_data

    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--seed", type=int, default=None, help="default: config random_seed (42)")
    ap.add_argument("--anomaly-rate", type=float, default=0.05)
    args = ap.parse_args(argv)

    paths = get_paths()
    config = load_config(root=paths.root)
    setup_logging(config=config, paths=paths)
    seed = config.random_seed if args.seed is None else args.seed

    data = prepare_fault_free_data(paths, config)          # holdout stays locked
    assert "holdout" not in data.features
    train, ev, meta = data["train"], data["evaluation"], data.metadata["evaluation"]
    rule = SingleFeatureThresholdDetector().fit(train)     # fixed threshold 1.0 = "any sensor outside its limit"
    gen = AnomalyGenerator().fit(train)

    rows = []
    for family in FAMILIES:
        r = gen.generate(ev, AnomalySpec(family, args.anomaly_rate), seed=seed, groups=meta["simulationRun"])
        flags = rule.detect(r.features).predictions
        s = in_range_summary(r.features, ev, r.labels.to_numpy(), rule.lower_, rule.upper_, flags)
        rows.append({"family": family, "n_events": int(len(r.events)), **s})
        del r

    out = {
        "purpose": "check that injected anomalies create no new single-sensor limit violations",
        "seed": seed, "anomaly_rate": args.anomaly_rate,
        "limits": "rule-check limits = training quantiles [0.0005, 0.9995] per feature (train runs only)",
        "evaluated_on": f"{meta['simulationRun'].nunique()} evaluation-role runs, {len(ev):,} rows, SYNTHETIC anomalies",
        "holdout_loaded": False,
        "versions": {"python": platform.python_version(), "numpy": np.__version__, "pandas": pd.__version__},
        "created_local": dt.datetime.now().strftime("%Y%m%d-%H%M%S"),
        "per_family": rows,
    }
    target = paths.reports_dir / "in_range_check.json"
    if target.exists():
        target = target.with_name(f"in_range_check.rerun-{out['created_local']}.json")
    target = safe_output_path(target, paths)
    target.write_text(json.dumps(out, indent=2), encoding="utf-8")
    print(pd.DataFrame(rows).set_index("family").round(4).to_string())
    print("written:", target.relative_to(paths.root))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
