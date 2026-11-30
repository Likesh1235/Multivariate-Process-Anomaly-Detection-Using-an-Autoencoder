import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { fmtDateTime, fmtInt, fmtNum, fmtPct } from "../lib/format";
import { detectorLabel, meanOverFamilies, reading, readingCounts, research, type DifferenceRow } from "../lib/research";
import { Badge, Banner, InfoTip, MetricTile, Panel, Readouts } from "../components/ui/primitives";
import { RouteHeader } from "../components/layout/RouteHeader";

const MAIN_DETECTORS = ["rule_check_equal_fpr", "pca", "autoencoder"] as const;

const PIPELINE: { step: string; detail: string }[] = [
  { step: "TEP dataset", detail: "Fault-free simulation runs of the Tennessee Eastman chemical process: 52 sensor and control variables per sample." },
  { step: "Run-level split", detail: "Whole simulation runs go to one role only (train, validation, calibration, evaluation, holdout), so neighbouring time steps never leak between roles." },
  { step: "Scaling", detail: "Each variable is standardised with the mean and standard deviation of the TRAIN runs only; the same scaler is saved inside the model for inference." },
  { step: "Autoencoder", detail: "A small neural network learns to compress normal data to 8 numbers and rebuild it. It only ever sees normal data during training." },
  { step: "Reconstruction error", detail: "Score = mean squared difference between the input and the rebuilt sample. Unusual combinations of values are rebuilt badly and score high." },
  { step: "Threshold", detail: "Chosen on separate calibration runs so that about 1 % of normal samples raise an alarm (target false-positive rate 1 %)." },
  { step: "Synthetic anomalies", detail: "Six documented anomaly families are injected into the evaluation runs, keeping every single sensor inside its normal range." },
  { step: "Evaluation", detail: "Rule check, PCA and autoencoder are scored on the SAME labelled rows at the SAME false-alarm rate: precision, recall, F1, FPR, PR-AUC." },
];

const LIMITATIONS = [
  "All anomalies are synthetic (injected by a documented generator). Real TEP fault detection was not evaluated.",
  "Row-level recall at 1 % false alarms is low (about 1 % to 31 % depending on the family) for every detector.",
  "The autoencoder beats the single-variable rule check but does not beat the linear PCA baseline on any family; it is worse on three.",
  "minor_component_shift is at chance level for every detector.",
  "Robustness and ablation use one seed per variant; retrained models differ between Windows and Linux, so variant rankings are not supported.",
  "This is a historical-data demonstration. There is no live plant connection; the Live Monitor replays a user-supplied file.",
  "Holdout runs 42, 196, 241 and 304 were scored once by an early notebook and are excluded from the live demo.",
];

function Num({ v, pct, digits = 3 }: { v: number | null | undefined; pct?: boolean; digits?: number }) {
  if (v === null || v === undefined || !Number.isFinite(v)) return <span className="text-ink-faint">—</span>;
  return <span className="num">{pct ? fmtPct(v, 1) : fmtNum(v, digits)}</span>;
}

function ReadingBadge({ d }: { d: DifferenceRow | undefined }) {
  if (!d) return <span className="text-ink-faint">—</span>;
  const tone = d.reading === "autoencoder higher" ? "ok" : d.reading === "autoencoder lower" ? "danger" : "neutral";
  const title = d.ci_low !== null && d.ci_high !== null ? `mean ${fmtNum(d.mean, 3)}, 95 % interval ${fmtNum(d.ci_low, 3)} to ${fmtNum(d.ci_high, 3)}` : undefined;
  return <Badge tone={tone} title={title}>{d.reading}</Badge>;
}

function Table({ label, head, children }: { label: string; head: ReactNode; children: ReactNode }) {
  return (
    <div className="table-shell" role="region" aria-label={label} tabIndex={0}>
      <table className="data-table">
        <caption className="sr-only">{label}</caption>
        <thead>{head}</thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function ResearchPage() {
  const r = research;
  const [platform, setPlatform] = useState<"windows" | "cloud">("windows");
  const totalNewViolations = r.families.reduce((a, f) => a + f.rows_with_new_violation, 0);
  const totalInjected = r.families.reduce((a, f) => a + f.n_injected_rows, 0);
  const aeRecall = meanOverFamilies(r.comparison, "autoencoder", "recall");
  const ruleRecall = meanOverFamilies(r.comparison, "rule_check_equal_fpr", "recall");
  const pcaRecall = meanOverFamilies(r.comparison, "pca", "recall");
  const vsRule = readingCounts(r.differences, "rule_check_equal_fpr");
  const vsPca = readingCounts(r.differences, "pca");
  const families = r.families.map((f) => f.family);
  const nFam = families.length;
  const first = r.comparison[0];
  const prevalence = first && first.n > 0 ? first.n_positive / first.n : null;

  return (
    <div className="space-y-6">
      <RouteHeader />
      <Banner tone="info" title="Saved experiment results — historical data, synthetic anomalies">
        Every number on this page is copied from a saved result file by <span className="font-mono">{r.generated_by}</span> (exported {fmtDateTime(r.generated_utc)}).
        The anomalies were injected into fault-free Tennessee Eastman data by a documented generator; they are not real plant faults. Live scoring of
        your own samples is on the <Link className="underline hover:text-accent" to="/predictions">Predictions</Link> page.
      </Banner>

      <Panel title="Research question and answer" subtitle="Can an autoencoder detect multivariate anomalies that a single-variable rule check misses?">
        <Readouts label="Key results" className="grid-cols-2 lg:grid-cols-4">
          <MetricTile cell label="New out-of-range values" value={fmtInt(totalNewViolations)} tone={totalNewViolations === 0 ? "ok" : "danger"}
            hint="Injected values that moved a sensor outside its normal training range. Zero means every anomaly is individually in range."
            footnote={`across ${fmtInt(totalInjected)} injected rows`} />
          <MetricTile cell label="Rule check mean recall" value={fmtPct(ruleRecall, 1)}
            hint="Share of injected anomalous rows the single-variable rule check flags, at the same 1 % false-alarm rate as the other detectors (mean over families)."
            footnote="at equal 1 % false-alarm rate" />
          <MetricTile cell label="Autoencoder mean recall" value={fmtPct(aeRecall, 1)}
            footnote={`higher than rule check on ${vsRule["autoencoder higher"] ?? 0} of ${nFam} families`} />
          <MetricTile cell label="PCA mean recall" value={fmtPct(pcaRecall, 1)}
            hint="PCA is a linear baseline that also uses reconstruction error."
            footnote={`autoencoder lower on ${vsPca["autoencoder lower"] ?? 0}, no clear difference on ${vsPca["no clear difference"] ?? 0}`} />
        </Readouts>
        <div className="mt-4 space-y-2 text-[0.8125rem] leading-relaxed text-ink">
          <p><b className="font-semibold">Yes, partly.</b> The injected anomalies keep every sensor inside its own normal range, so the rule check flags them at about the
            same rate as it flags normal rows. At the same false-alarm rate the autoencoder detects clearly more of them on {vsRule["autoencoder higher"] ?? 0} of {nFam} families
            (run-level bootstrap, 95 % intervals).</p>
          <p><b className="font-semibold">But:</b> the linear PCA baseline does as well or better on every family, and absolute recall is low. These are reported as found; no magnitude or threshold was tuned to change them.</p>
        </div>
      </Panel>

      <Panel title="Method" subtitle="From raw data to an alarm, in order">
        <ol className="grid gap-2 md:grid-cols-2 xl:grid-cols-4">
          {PIPELINE.map((p, i) => (
            <li key={p.step} className="rounded-control border border-line bg-surface-2 px-3 py-2.5">
              <p className="text-xs font-semibold text-ink"><span className="num mr-1.5 text-accent">{i + 1}</span>{p.step}</p>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">{p.detail}</p>
            </li>
          ))}
        </ol>
      </Panel>

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="Dataset" subtitle={r.dataset.name}>
          <Table label="Dataset files" head={<tr><th scope="col">File</th><th scope="col" className="text-right">Rows</th><th scope="col" className="text-right">Columns</th><th scope="col" className="text-right">Runs × samples</th></tr>}>
            {r.dataset.files.map((f) => (
              <tr key={f.file}><td className="font-mono text-2xs">{f.file}</td><td className="num text-right">{fmtInt(f.rows)}</td><td className="num text-right">{f.columns}</td><td className="num text-right">{f.runs} × {f.samples_per_run}</td></tr>
            ))}
          </Table>
          <p className="mt-3 text-xs text-ink-muted">{r.dataset.n_features} process variables (xmeas_1–41, xmv_1–11) are model inputs. Metadata columns <span className="font-mono">{r.dataset.metadata_columns.join(", ")}</span> are never used as inputs. Shapes verified by: {r.dataset.shape_evidence}.</p>
        </Panel>
        <Panel title="Data roles" subtitle="Whole simulation runs per role; seed 42">
          <Table label="Data roles" head={<tr><th scope="col">Role</th><th scope="col">Used for</th><th scope="col" className="text-right">Rows</th></tr>}>
            <tr><td>Train</td><td className="text-xs text-ink-muted">fit scaler, autoencoder, PCA, rule limits, generator</td><td className="num text-right">{fmtInt(r.dataset.roles.train_rows)}</td></tr>
            <tr><td>Validation</td><td className="text-xs text-ink-muted">early stopping only</td><td className="num text-right">{fmtInt(r.dataset.roles.validation_rows)}</td></tr>
            <tr><td>Calibration</td><td className="text-xs text-ink-muted">choose thresholds (target 1 % false alarms)</td><td className="num text-right">{fmtInt(r.dataset.roles.calibration_rows)}</td></tr>
            <tr><td>Evaluation</td><td className="text-xs text-ink-muted">report results ({r.dataset.roles.evaluation_runs} runs)</td><td className="num text-right">{fmtInt(r.dataset.roles.evaluation_rows)}</td></tr>
            <tr><td>Holdout</td><td className="text-xs text-ink-muted">locked for the live demo</td><td className="num text-right">{r.dataset.roles.holdout_runs} runs</td></tr>
          </Table>
          <p className="mt-3 text-xs text-ink-muted">Model: {r.model.architecture}; {fmtInt(r.model.training_summary.n_parameters)} parameters; best epoch {r.model.training_summary.best_epoch} of {r.model.training_summary.epochs_run}. Threshold <span className="num">{fmtNum(r.model.threshold, 4)}</span> ({r.model.threshold_source}).</p>
        </Panel>
      </div>

      <Panel title="Synthetic anomaly experiment" subtitle={`${r.in_range_source.evaluated_on}; seed ${r.in_range_source.seed}; ${fmtPct(r.in_range_source.anomaly_rate, 0)} of rows per family`}
        eyebrow="outputs/metrics/in_range_check.json">
        <Table label="Anomaly families and in-range evidence" head={
          <tr>
            <th scope="col">Family</th><th scope="col">What is injected</th><th scope="col" className="text-right">Events</th><th scope="col" className="text-right">Rows</th>
            <th scope="col" className="text-right">New out-of-range <InfoTip text="Rows where an injected value pushed a sensor outside its training limits. The generator guarantees this is 0." /></th>
            <th scope="col" className="text-right">All sensors in range <InfoTip text="After injection, compared with the same rows before injection. Clean data itself is outside the limits a few % of the time." /></th>
            <th scope="col" className="text-right">Rule flags: injected / clean</th>
          </tr>}>
          {r.families.map((f) => (
            <tr key={f.family}>
              <td className="font-mono text-2xs">{f.family}</td>
              <td className="max-w-[300px] text-xs text-ink-muted">{f.description}</td>
              <td className="num text-right">{fmtInt(f.n_events)}</td>
              <td className="num text-right">{fmtInt(f.n_injected_rows)}</td>
              <td className="text-right"><Badge tone={f.rows_with_new_violation === 0 ? "ok" : "danger"}>{fmtInt(f.rows_with_new_violation)}</Badge></td>
              <td className="num text-right">{fmtPct(f.fraction_rows_all_in_range_after, 1)} <span className="text-ink-faint">(before {fmtPct(f.fraction_same_rows_all_in_range_before, 1)})</span></td>
              <td className="num text-right">{fmtPct(f.rule_flag_rate_injected_rows, 1)} / {fmtPct(f.rule_flag_rate_clean_rows, 1)}</td>
            </tr>
          ))}
        </Table>
        <p className="mt-3 text-xs text-ink-muted">Limits: {r.in_range_source.limits}. The rule check (fixed limits) flags injected rows at about the same rate as clean rows, i.e. it cannot tell them apart.</p>
      </Panel>

      <Panel title="Detector comparison at equal false-alarm rate" eyebrow="outputs/metrics/equal_fpr_comparison.csv"
        subtitle={`Same labelled rows for every detector; thresholds from calibration runs at target FPR ${fmtPct(r.setup.target_fpr, 0)}; ${fmtInt(r.setup.eval_rows)} evaluation rows`}>
        <Table label="Recall, precision and PR-AUC per family and detector" head={
          <tr>
            <th scope="col">Family</th><th scope="col">Detector</th>
            <th scope="col" className="text-right">Recall</th><th scope="col" className="text-right">Precision</th><th scope="col" className="text-right">F1</th>
            <th scope="col" className="text-right">FPR</th><th scope="col" className="text-right">PR-AUC</th><th scope="col" className="text-right">TP / FP / FN</th>
            <th scope="col">AE vs rule <InfoTip text="PR-AUC, autoencoder minus baseline, run-level bootstrap 95 % interval. Hover a badge for the numbers." /></th><th scope="col">AE vs PCA</th>
          </tr>}>
          {families.flatMap((fam) => MAIN_DETECTORS.map((det, i) => {
            const row = r.comparison.find((c) => c.family === fam && c.detector === det);
            return (
              <tr key={`${fam}-${det}`} className={i === 0 ? "border-t-2 border-line-strong" : undefined}>
                {i === 0 && <td rowSpan={MAIN_DETECTORS.length} className="align-top font-mono text-2xs">{fam}</td>}
                <td className={det === "autoencoder" ? "font-medium" : undefined}>{detectorLabel(det)}</td>
                <td className="text-right"><Num v={row?.recall} /></td>
                <td className="text-right"><Num v={row?.precision} /></td>
                <td className="text-right"><Num v={row?.f1} /></td>
                <td className="text-right"><Num v={row?.false_positive_rate} pct /></td>
                <td className="text-right"><Num v={row?.pr_auc} /></td>
                <td className="num text-right text-ink-muted">{row ? `${fmtInt(row.tp)} / ${fmtInt(row.fp)} / ${fmtInt(row.fn)}` : "—"}</td>
                {i === 0 && <td rowSpan={MAIN_DETECTORS.length} className="align-top"><ReadingBadge d={reading(r.differences, fam, "rule_check_equal_fpr")} /></td>}
                {i === 0 && <td rowSpan={MAIN_DETECTORS.length} className="align-top"><ReadingBadge d={reading(r.differences, fam, "pca")} /></td>}
              </tr>
            );
          }))}
        </Table>
        <p className="mt-3 text-xs text-ink-muted">About {fmtPct(prevalence, 0)} of evaluation rows are anomalous, so a random detector has PR-AUC ≈ {fmtNum(prevalence, 2)}. Accuracy is not used because it is dominated by normal rows. Confusion matrices per detector are on the <Link className="underline hover:text-accent" to="/evaluation">Evaluation</Link> page.</p>
      </Panel>

      <Panel title="Threshold sensitivity" eyebrow="outputs/metrics/threshold_sensitivity.json" subtitle="All families pooled; the saved model, thresholds from calibration runs only (descriptive, not used to choose anything)">
        <Table label="Threshold sensitivity" head={<tr><th scope="col">Detector</th><th scope="col" className="text-right">Target FPR</th><th scope="col" className="text-right">Measured FPR</th><th scope="col" className="text-right">Row recall</th><th scope="col" className="text-right">Precision</th><th scope="col" className="text-right">Event recall <InfoTip text="An injected event counts as detected when at least one of its rows raises an alarm (mean over families)." /></th></tr>}>
          {r.threshold_sensitivity.map((s) => (
            <tr key={`${s.detector}-${s.target_fpr}`}>
              <td>{detectorLabel(s.detector)}</td><td className="num text-right">{fmtPct(s.target_fpr, 1)}</td><td className="num text-right">{fmtPct(s.clean_eval_false_alarm_rate, 2)}</td>
              <td className="text-right"><Num v={s.recall} /></td><td className="text-right"><Num v={s.precision} /></td><td className="text-right"><Num v={s.mean_event_recall} /></td>
            </tr>
          ))}
        </Table>
      </Panel>

      <Panel title="Robustness and ablation" subtitle="Single seed per variant — leads, not findings"
        actions={
          <label className="flex items-center gap-2 text-xs text-ink-muted">Run
            <select className="select w-auto py-1 text-xs" value={platform} onChange={(e) => setPlatform(e.target.value as "windows" | "cloud")}>
              <option value="windows">Windows (win01)</option><option value="cloud">Cloud Linux (20261021)</option>
            </select>
          </label>}>
        <div className="grid gap-6 xl:grid-cols-2">
          <div>
            <p className="eyebrow mb-2">Input noise, fixed clean threshold</p>
            <Table label="Robustness to input noise" head={<tr><th scope="col" className="text-right">Noise (std)</th><th scope="col" className="text-right">AE false alarms</th><th scope="col" className="text-right">PCA false alarms</th><th scope="col" className="text-right">AE PR-AUC</th><th scope="col" className="text-right">PCA PR-AUC</th></tr>}>
              {r.robustness[platform].map((row) => (
                <tr key={row.sigma}>
                  <td className="num text-right">{row.sigma}</td>
                  <td className="text-right"><Num v={row.autoencoder} pct /></td><td className="text-right"><Num v={row.pca} pct /></td>
                  <td className="text-right"><Num v={row.autoencoder_mean_pr_auc} /></td><td className="text-right"><Num v={row.pca_mean_pr_auc} /></td>
                </tr>
              ))}
            </Table>
            <p className="mt-2 text-xs text-ink-muted">Noise of 0.25 std multiplies false alarms about 4×; 0.5 std makes the fixed threshold unusable. Robustness results are identical on Windows and Linux.</p>
          </div>
          <div>
            <p className="eyebrow mb-2">Model variants (mean over families, ~1 % FPR)</p>
            <Table label="Ablation" head={<tr><th scope="col">Model</th><th scope="col" className="text-right">Recall</th><th scope="col" className="text-right">ROC-AUC</th><th scope="col" className="text-right">PR-AUC</th></tr>}>
              {r.ablation[platform].map((a) => (
                <tr key={a.detector}><td className={a.detector === "pca" ? "font-medium" : undefined}>{detectorLabel(a.detector)}</td>
                  <td className="text-right"><Num v={a.recall} /></td><td className="text-right"><Num v={a.roc_auc} /></td><td className="text-right"><Num v={a.pr_auc} /></td></tr>
              ))}
            </Table>
            <p className="mt-2 text-xs text-ink-muted">Retraining the same configuration with other seeds or on another platform moves PR-AUC by up to about 0.1, so no variant is shown to beat PCA.</p>
          </div>
        </div>
      </Panel>

      <Panel title="Limitations and what is not claimed">
        <ul className="list-disc space-y-1.5 pl-5 text-[0.8125rem] leading-relaxed text-ink">
          {LIMITATIONS.map((l) => <li key={l}>{l}</li>)}
        </ul>
      </Panel>

      <Panel title="Sources" subtitle="Files this page was built from (SHA-256, first 12 characters)">
        <ul className="grid gap-1 text-xs sm:grid-cols-2">
          {r.sources.map((s) => (
            <li key={s.key} className="flex justify-between gap-3 border-b border-line/70 pb-1"><span className="truncate font-mono">{s.path}</span><span className="font-mono text-ink-faint">{s.sha256.slice(0, 12)}</span></li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
