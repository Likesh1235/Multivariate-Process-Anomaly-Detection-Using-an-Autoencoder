import { describe, expect, it } from "vitest";
import { cleanFalseAlarmRows, comparisonFamilies, detectorLabel, offOperatingPoint, summariseDetectors } from "../lib/evaluationSummary";

const metrics = {
  detector_comparison: [
    { family: "a", detector: "rule_check_equal_fpr", tp: 1, fn: 99, recall: 0.01 },
    { family: "a", detector: "autoencoder", tp: 30, fn: 70, recall: 0.3 },
    { family: "b", detector: "rule_check_equal_fpr", tp: 3, fn: 297, recall: 0.01 },
    { family: "b", detector: "autoencoder", tp: 30, fn: 270, recall: 0.1 },
  ],
  clean_false_alarm_by_detector: [
    { detector: "rule_check_equal_fpr", threshold: 1.12, clean_false_alarm_rate: 0.0108, per_run_min: 0, per_run_median: 0.008, per_run_max: 0.077 },
    { detector: "autoencoder", threshold: 0.885, clean_false_alarm_rate: 0.0104 },
  ],
};

describe("evaluation summary", () => {
  it("pools recall from TP/FN counts across families, in first-seen order", () => {
    const rows = summariseDetectors(metrics);
    expect(rows.map((r) => r.detector)).toEqual(["rule_check_equal_fpr", "autoencoder"]);
    expect(rows[1].recall).toBeCloseTo(60 / 400); // pooled, not the mean of 0.3 and 0.1
    expect(rows[1].recallBasis).toBe("pooled");
    expect(rows[1].cleanFpr).toBeCloseTo(0.0104);
    expect(rows[0].families).toBe(2);
  });

  it("falls back to the mean recall only when counts are missing, and says so", () => {
    const rows = summariseDetectors({ detector_comparison: [{ family: "a", detector: "pca", recall: 0.2 }, { family: "b", detector: "pca", recall: 0.4 }] });
    expect(rows[0].recall).toBeCloseTo(0.3);
    expect(rows[0].recallBasis).toBe("mean");
    expect(rows[0].cleanFpr).toBeNull();
  });

  it("returns nothing for reports without a comparison table", () => {
    expect(summariseDetectors({})).toEqual([]);
    expect(cleanFalseAlarmRows({})).toEqual([]);
    expect(comparisonFamilies({})).toEqual([]);
  });

  it("flags detectors far from the common false-alarm rate", () => {
    const rows = summariseDetectors({
      detector_comparison: [
        { family: "a", detector: "rule_check_fixed", tp: 5, fn: 95 }, { family: "a", detector: "pca", tp: 17, fn: 83 },
        { family: "a", detector: "autoencoder", tp: 15, fn: 85 },
      ],
      clean_false_alarm_by_detector: [
        { detector: "rule_check_fixed", clean_false_alarm_rate: 0.0441 }, { detector: "pca", clean_false_alarm_rate: 0.0097 },
        { detector: "autoencoder", clean_false_alarm_rate: 0.0104 },
      ],
    });
    expect(offOperatingPoint(rows).map((r) => r.detector)).toEqual(["rule_check_fixed"]);
  });

  it("keeps clean false-alarm rows and readable detector names", () => {
    expect(cleanFalseAlarmRows(metrics)[0]).toMatchObject({ detector: "rule_check_equal_fpr", rate: 0.0108, perRunMax: 0.077 });
    expect(detectorLabel("pca")).toBe("PCA");
    expect(detectorLabel("something_new")).toBe("something_new");
  });
});
