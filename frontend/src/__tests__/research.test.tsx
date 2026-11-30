import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { meanOverFamilies, readingCounts, research, type ComparisonRow, type DifferenceRow } from "../lib/research";
import { mockClient, renderRoute } from "../test/utils";

describe("research summary helpers", () => {
  const rows = [
    { family: "a", detector: "autoencoder", recall: 0.2 },
    { family: "b", detector: "autoencoder", recall: 0.4 },
    { family: "a", detector: "pca", recall: null },
  ] as unknown as ComparisonRow[];

  it("averages only finite values of one detector", () => {
    expect(meanOverFamilies(rows, "autoencoder", "recall")).toBeCloseTo(0.3);
    expect(meanOverFamilies(rows, "pca", "recall")).toBeNull();
    expect(meanOverFamilies(rows, "missing", "recall")).toBeNull();
  });

  it("counts bootstrap readings per baseline and metric", () => {
    const diffs = [
      { family: "a", metric: "pr_auc", autoencoder_minus: "pca", reading: "autoencoder lower" },
      { family: "b", metric: "pr_auc", autoencoder_minus: "pca", reading: "no clear difference" },
      { family: "b", metric: "recall", autoencoder_minus: "pca", reading: "autoencoder higher" },
    ] as DifferenceRow[];
    expect(readingCounts(diffs, "pca")).toEqual({ "autoencoder lower": 1, "no clear difference": 1 });
  });

  it("the exported summary is internally consistent", () => {
    expect(research.families.length).toBe(6);
    expect(research.comparison.filter((c) => c.detector === "autoencoder")).toHaveLength(6);
    for (const c of research.comparison) {
      expect(c.tp + c.fn).toBe(c.n_positive);
      expect(c.tp + c.fp + c.tn + c.fn).toBe(c.n);
    }
    expect(research.sources.every((s) => /^[0-9a-f]{64}$/.test(s.sha256))).toBe(true);
  });
});

describe("research page", () => {
  it("renders saved results with their provenance and the synthetic-data warning", async () => {
    renderRoute("/research", mockClient());
    expect(await screen.findByText("Research question and answer")).toBeInTheDocument();
    expect(screen.getByText(/historical data, synthetic anomalies/)).toBeInTheDocument();
    const keyResults = screen.getByRole("group", { name: "Key results" });
    expect(within(keyResults).getByText("New out-of-range values")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Anomaly families and in-range evidence" })).toBeInTheDocument();
    expect(screen.getByText("Limitations and what is not claimed")).toBeInTheDocument();
    expect(screen.getByText("outputs/metrics/equal_fpr_comparison.csv", { selector: "span.font-mono" })).toBeInTheDocument();
  });

  it("is reachable from the navigation", async () => {
    renderRoute("/", mockClient());
    expect((await screen.findAllByRole("link", { name: /Research Results/ })).length).toBeGreaterThan(0);
  });
});
