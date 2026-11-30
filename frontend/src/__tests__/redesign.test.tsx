import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { focusedMax } from "../components/charts/ReconstructionErrorChart";
import { PredictionTable } from "../components/predictions/PredictionTable";
import { historyTimeline } from "../lib/chartData";
import { historyItem, historyPage } from "../test/fixtures";
import { mockClient, renderRoute, waitForApiStatus } from "../test/utils";

describe("reconstruction-error chart axis", () => {
  it("keeps every regular point and the threshold inside the focused range", () => {
    const items = [0.1, 0.2, 0.3, 1.7, 4100].map((e, i) => ({ ...historyItem(i + 1), reconstruction_error: e, threshold: 0.885, is_anomaly: e > 0.885 }));
    const cap = focusedMax(historyTimeline(items), 0.885);
    expect(cap).toBeGreaterThanOrEqual(1.7);         // the largest regular point is still on scale
    expect(cap).toBeGreaterThan(0.885);              // so is the threshold
    expect(cap).toBeLessThan(4100);                  // the outlier is not allowed to flatten the axis
  });

  it("needs no clipping when there are no outliers", () => {
    const items = [0.1, 0.5, 0.9].map((e, i) => ({ ...historyItem(i + 1), reconstruction_error: e, threshold: 0.885 }));
    expect(focusedMax(historyTimeline(items), 0.885)).toBeGreaterThanOrEqual(0.9);
  });
});

describe("prediction table", () => {
  it("opens a record's details and closes them with Escape", async () => {
    const user = userEvent.setup();
    render(<PredictionTable items={[historyItem(7, true)]} caption="Records" />);
    await user.click(screen.getByRole("button", { name: "Inspect record 7" }));
    const dialog = screen.getByRole("dialog", { name: /Record #7/ });
    expect(dialog).toHaveTextContent("xmeas_9");
    expect(dialog).toHaveTextContent("not a verified cause");
    expect(screen.getByRole("button", { name: "Close record details" })).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("overview indicators", () => {
  it("shows the measured health response time, never a made-up one", async () => {
    renderRoute("/", mockClient({ history: vi.fn().mockResolvedValue(historyPage([2, 1], 2, null, 200)) }));
    await waitForApiStatus("Connected");
    expect(await screen.findByText(/^Response time \d+ ms$/)).toBeInTheDocument();
  });

  it("uses the route table for the page heading", async () => {
    renderRoute("/history");
    expect(screen.getByRole("heading", { level: 1, name: "Prediction History" })).toBeInTheDocument();
  });
});
