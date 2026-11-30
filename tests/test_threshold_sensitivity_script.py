"""Light checks for scripts/run_threshold_sensitivity.py (pure helper functions; no training, no real data)."""

import importlib.util
import math
from pathlib import Path

import numpy as np
import pytest

_SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "run_threshold_sensitivity.py"


@pytest.fixture(scope="module")
def thr():
    spec = importlib.util.spec_from_file_location("run_threshold_sensitivity", _SCRIPT)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_confusion_counts_and_rates(thr):
    labels = np.array([1, 1, 1, 0, 0, 0, 0, 0], dtype=bool)
    flagged = np.array([1, 0, 0, 1, 0, 0, 0, 0], dtype=bool)
    cm = thr._confusion(labels, flagged)
    assert (cm["tp"], cm["fp"], cm["fn"], cm["tn"]) == (1, 1, 2, 4)
    assert cm["precision"] == pytest.approx(0.5) and cm["recall"] == pytest.approx(1 / 3)
    assert cm["f1"] == pytest.approx(0.4)


def test_confusion_with_nothing_flagged_has_zero_f1_and_nan_precision(thr):
    cm = thr._confusion(np.array([1, 0], dtype=bool), np.array([0, 0], dtype=bool))
    assert cm["recall"] == 0.0 and cm["f1"] == 0.0 and math.isnan(cm["precision"])


def test_event_recall_counts_an_event_once_if_any_row_is_flagged(thr):
    event_ids = np.array([-1, 0, 0, 0, -1, 1, 1, -1, 2])
    flagged = np.array([0, 0, 1, 0, 1, 0, 0, 0, 1], dtype=bool)   # event 0 hit, event 1 missed, event 2 hit
    recall, n_events = thr._event_recall(event_ids, flagged)
    assert n_events == 3 and recall == pytest.approx(2 / 3)


def test_event_recall_without_events_is_nan(thr):
    recall, n_events = thr._event_recall(np.array([-1, -1]), np.array([True, False]))
    assert n_events == 0 and math.isnan(recall)


def test_target_fprs_are_sorted_probabilities(thr):
    assert list(thr.TARGET_FPRS) == sorted(thr.TARGET_FPRS) and all(0 < f < 1 for f in thr.TARGET_FPRS)
