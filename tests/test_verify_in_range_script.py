"""Unit tests for scripts/verify_in_range.py (pure helper only; no data files, no TensorFlow)."""
import importlib.util
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "verify_in_range.py"
spec = importlib.util.spec_from_file_location("verify_in_range", SCRIPT)
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)


def _frames():
    clean = pd.DataFrame({"a": [0.0, 0.5, 2.0, 0.1], "b": [0.0, -0.5, 0.0, 0.2]})
    lower, upper = np.array([-1.0, -1.0]), np.array([1.0, 1.0])
    return clean, lower, upper


def test_counts_new_violation_only_when_value_was_inside_before():
    clean, lower, upper = _frames()
    after = clean.copy()
    after.loc[1, "a"] = 1.5      # was inside (0.5) -> now outside: NEW violation
    after.loc[2, "a"] = 2.5      # was already outside (2.0): not new
    labels = np.array([False, True, True, False])
    s = mod.in_range_summary(after, clean, labels, lower, upper, rule_flags=np.array([0, 1, 1, 0]))
    assert s["n_injected_rows"] == 2
    assert s["rows_with_new_violation"] == 1
    assert s["fraction_rows_all_in_range_after"] == 0.0
    assert s["fraction_same_rows_all_in_range_before"] == 0.5
    assert s["rule_flag_rate_injected_rows"] == 1.0
    assert s["rule_flag_rate_clean_rows"] == 0.0


def test_in_range_injection_reports_zero_new_violations():
    clean, lower, upper = _frames()
    after = clean.copy()
    after.loc[[0, 1], "b"] = [0.9, -0.9]   # moved but still inside
    labels = np.array([True, True, False, False])
    s = mod.in_range_summary(after, clean, labels, lower, upper, rule_flags=np.zeros(4))
    assert s["rows_with_new_violation"] == 0
    assert s["fraction_rows_all_in_range_after"] == 1.0
    assert s["rule_flag_rate_injected_rows"] == 0.0


def test_shape_mismatch_is_rejected():
    clean, lower, upper = _frames()
    with pytest.raises(ValueError):
        mod.in_range_summary(clean.iloc[:2], clean, np.array([True, False]), lower, upper, np.zeros(2))
