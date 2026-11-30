"""Tests for scripts/export_research_summary.py: the dashboard summary must copy saved results exactly."""
import importlib.util
import json
from pathlib import Path

import pandas as pd
import pytest

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "scripts" / "export_research_summary.py"
spec = importlib.util.spec_from_file_location("export_research_summary", SCRIPT)
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)

_missing = [rel for rel in mod.SOURCES.values() if not (ROOT / rel).is_file()]
needs_results = pytest.mark.skipif(bool(_missing), reason=f"saved result files not present: {_missing[:3]}")


def test_missing_sources_raise(tmp_path):
    with pytest.raises(FileNotFoundError):
        mod.build(tmp_path)


def test_clean_handles_nan_and_numpy():
    import numpy as np
    assert mod._clean(float("nan")) is None
    assert mod._clean(np.float64(0.5)) == 0.5
    assert mod._clean(np.int64(3)) == 3


@needs_results
def test_summary_copies_saved_comparison_exactly():
    summary = mod.build(ROOT)
    csv = pd.read_csv(ROOT / "outputs" / "metrics" / "equal_fpr_comparison.csv")
    assert len(summary["comparison"]) == len(csv)
    for row in summary["comparison"]:
        ref = csv[(csv.family == row["family"]) & (csv.detector == row["detector"])].iloc[0]
        for key in ("precision", "recall", "f1", "false_positive_rate", "pr_auc", "roc_auc", "tp", "fp", "fn", "tn"):
            assert row[key] == pytest.approx(ref[key], rel=0, abs=0), key
    json.dumps(summary, allow_nan=False)  # strict JSON: no NaN reaches the dashboard


@needs_results
def test_committed_dashboard_file_matches_current_results():
    """If this fails, re-run scripts/export_research_summary.py so the dashboard shows the current results."""
    committed = ROOT / "frontend" / "src" / "data" / "research_summary.json"
    if not committed.is_file():
        pytest.skip("dashboard summary not exported yet")
    saved = json.loads(committed.read_text(encoding="utf-8"))
    fresh = mod.build(ROOT)
    assert {s["path"]: s["sha256"] for s in saved["sources"]} == {s["path"]: s["sha256"] for s in fresh["sources"]}
