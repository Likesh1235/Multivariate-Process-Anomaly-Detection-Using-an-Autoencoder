import { Activity, ArrowRight, Database, FlaskConical, Radar, RefreshCw, Workflow } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useApiClient } from "../lib/api/ApiClientContext";
import { aggregateContributions, anomalyRate, historyTimeline } from "../lib/chartData";
import { fmtDateTime, fmtInt, fmtNum, fmtPct, fmtRelative } from "../lib/format";
import { MODEL_STATUS_LABELS, type MetricsResponse } from "../lib/api/types";
import { STATUS_POLL_MS } from "../lib/config";
import { useResource } from "../hooks/useResource";
import { useStatus } from "../state/StatusContext";
import { ReconstructionErrorChart } from "../components/charts/ReconstructionErrorChart";
import { SensorContributionChart } from "../components/charts/SensorContributionChart";
import { ModelDetailsPanel } from "../components/model/ModelDetailsPanel";
import { SystemHealthPanel, type HealthCheck } from "../components/overview/SystemHealthPanel";
import { PredictionTable } from "../components/predictions/PredictionTable";
import { RouteHeader } from "../components/layout/RouteHeader";
import { Badge, Banner, Button, EmptyState, LoadingState, MetricCard, Panel, SkeletonRows } from "../components/ui/primitives";
import { ErrorState } from "../components/ui/ErrorState";
import { Tabs } from "../components/ui/Tabs";
import { DetectorSummaryList } from "../components/evaluation/DetectorSummary";
import { comparisonFamilies, summariseDetectors } from "../lib/evaluationSummary";

const RECENT_LIMIT = 200; // <= API history_max_page_size (500)
const WINDOWS = [50, 100, 200];
type Rank = "top1" | "share";

export function OverviewPage() {
  const client = useApiClient();
  const status = useStatus();
  const online = status.connection === "online";
  const dbOk = status.databaseAvailable;
  const [windowSize, setWindowSize] = useState(100);
  const [rank, setRank] = useState<Rank>("top1");

  // Reloaded whenever the status check runs (manual refresh or polling), so every number has the same freshness.
  const tick = status.lastChecked?.getTime();
  const recent = useResource((signal) => client.history({ limit: RECENT_LIMIT }, signal), [client, tick], online && dbOk);
  const flagged = useResource((signal) => client.history({ limit: 1, anomaliesOnly: true }, signal), [client, tick], online && dbOk);
  const metrics = useResource<MetricsResponse>((signal) => client.metrics(signal), [client], online);

  const items = recent.data?.items ?? [];
  const total = recent.data?.total ?? null;
  const flaggedTotal = flagged.data?.total ?? null;
  const rate = total !== null && flaggedTotal !== null ? anomalyRate(flaggedTotal, total) : null;
  const timeline = useMemo(() => historyTimeline(items).slice(-windowSize), [items, windowSize]);
  const ranking = useMemo(() => aggregateContributions(items.map((i) => i.top_features)), [items]);
  const contributors = useMemo(() => (rank === "top1"
    ? ranking.filter((c) => c.topOneCount > 0).sort((a, b) => b.topOneCount - a.topOneCount || b.appearances - a.appearances)
    : [...ranking].sort((a, b) => b.meanShare - a.meanShare)).slice(0, 8), [ranking, rank]);
  const report = metrics.data && metrics.data.available ? metrics.data.report : null;
  const detectorRows = useMemo(() => (report ? summariseDetectors(report.metrics) : []), [report]);
  const familyCount = useMemo(() => (report ? comparisonFamilies(report.metrics).length : 0), [report]);
  const topK = items[0]?.top_features.length ?? 0;
  const checking = status.connection === "checking";
  const modelLabel = status.health ? (status.modelReady ? "Ready" : MODEL_STATUS_LABELS[status.health.model.status] ?? status.health.model.status) : "Unknown";
  const latest = items[0];

  const checks: HealthCheck[] = [
    {
      label: "API reachable", to: "/settings",
      tone: checking ? "checking" : online ? "ok" : "danger",
      state: checking ? "Checking" : online ? "Online" : "Offline",
      detail: online ? `GET /health · API v${status.health?.api_version}${status.healthLatencyMs !== null ? ` · ${Math.round(status.healthLatencyMs)} ms` : ""}` : checking ? "Waiting for the first answer" : status.healthError?.message ?? "No response",
    },
    {
      label: "Model loaded", to: "/settings",
      tone: !status.health ? (checking ? "checking" : "neutral") : status.modelReady ? "ok" : "warn",
      state: modelLabel,
      detail: status.modelReady && status.threshold !== null ? `Calibrated threshold ${fmtNum(status.threshold)}` : status.health?.model.reason ?? "Unknown until the API answers",
    },
    {
      label: "Predictions stored", to: "/history",
      tone: !online ? "neutral" : !dbOk ? "warn" : recent.error ? "danger" : recent.loading ? "checking" : (total ?? 0) > 0 ? "ok" : "neutral",
      state: !online ? "Unknown" : !dbOk ? "Unavailable" : recent.error ? "Error" : total === null ? "…" : `${fmtInt(total)} record${total === 1 ? "" : "s"}`,
      detail: !online ? "Needs the API" : !dbOk ? status.health?.database.reason ?? "History database unavailable" : total ? `Latest ${latest ? fmtRelative(latest.created_utc) : "—"}` : "Nothing scored yet",
    },
    {
      label: "Evaluation report", to: "/evaluation",
      tone: !online ? "neutral" : metrics.error ? "danger" : metrics.loading ? "checking" : report ? "ok" : "warn",
      state: !online ? "Unknown" : metrics.error ? "Error" : metrics.loading ? "…" : report ? "Available" : "Missing",
      detail: report ? `Generated ${fmtDateTime(report.generated_utc)}` : metrics.data && !metrics.data.available ? metrics.data.reason : "Needs the API",
    },
  ];

  const refreshing = status.refreshing || (recent.loading && Boolean(recent.data));
  return (
    <div className="space-y-6">
      <RouteHeader
        meta={<>
          <span className="flex items-center gap-1.5">
            <span className={online ? "h-1.5 w-1.5 rounded-full bg-ok" : "h-1.5 w-1.5 rounded-full bg-ink-faint"} aria-hidden />
            {status.lastChecked ? <>Updated <time dateTime={status.lastChecked.toISOString()}>{status.lastChecked.toLocaleTimeString()}</time></> : "Not updated yet"}
          </span>
          <span>{STATUS_POLL_MS > 0 ? `Refreshes every ${Math.round(STATUS_POLL_MS / 1000)} s while this tab is visible` : "Automatic refresh off"}</span>
        </>}
        actions={<Button icon={<RefreshCw className={refreshing ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} aria-hidden />} onClick={() => void status.refresh()} disabled={status.refreshing}>Refresh</Button>} />

      {status.connection === "offline" && (
        <Banner tone="danger" title="API unreachable" actions={<Button size="sm" onClick={() => void status.refresh()} loading={status.refreshing}>Retry</Button>}>
          Nothing on this page can be shown until the API answers. Start the backend, then retry. The configured base URL is listed in Settings.
        </Banner>
      )}

      <section aria-label="Key indicators" className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:gap-4 lg:grid-cols-3 2xl:grid-cols-6">
        <MetricCard label="API status" loading={checking} value={online ? "Online" : "Offline"} tone={online ? "neutral" : "danger"}
          status={!checking && <Badge tone={online ? "ok" : "danger"} dot>{online ? "Connected" : "No response"}</Badge>}
          sub={online ? (status.healthLatencyMs !== null ? `Response time ${Math.round(status.healthLatencyMs)} ms` : `API v${status.health?.api_version}`) : status.healthError?.message ?? "No response"}
          detail={status.lastChecked ? `Health checked ${status.lastChecked.toLocaleTimeString()}` : undefined} />
        <MetricCard label="Model status" loading={checking} value={modelLabel} tone={status.health && !status.modelReady ? "warn" : "neutral"}
          status={status.health && <Badge tone={status.modelReady ? "ok" : "warn"} dot>{status.modelReady ? "Loaded" : "Not ready"}</Badge>}
          sub={status.modelStatus?.model_id ? <>Model ID <span className="font-mono text-ink">{status.modelStatus.model_id}</span></> : status.health?.model.reason ?? "Unknown until the API answers"}
          detail={status.modelStatus?.loaded_utc ? `Loaded ${fmtRelative(status.modelStatus.loaded_utc)} · ${fmtDateTime(status.modelStatus.loaded_utc)}` : undefined} />
        <MetricCard label="Total predictions" loading={recent.loading && online && dbOk} value={total === null ? "—" : fmtInt(total)}
          hint="Total rows in the API's prediction-history database (GET /history total)."
          sub={!online ? "Needs the API" : !dbOk ? "History database unavailable" : "Stored in the API history"} />
        <MetricCard label="Detected anomalies" loading={flagged.loading && online && dbOk} value={flaggedTotal === null ? "—" : fmtInt(flaggedTotal)}
          tone={flaggedTotal ? "danger" : "neutral"}
          hint="Stored records with is_anomaly = true (reconstruction error above the calibrated threshold), and their share of all stored records."
          sub={rate !== null ? `${fmtPct(rate)} of stored records` : "No stored records"} />
        <MetricCard label="Detection threshold" value={status.threshold !== null ? fmtNum(status.threshold) : "—"} loading={checking}
          hint={status.thresholdSource ?? "Available once a calibrated model is loaded."}
          sub={status.thresholdSource ? <span title={status.thresholdSource}>{describeThresholdSource(status.thresholdSource)}</span> : "No calibrated model"}
          detail="Mean squared reconstruction error" />
        <MetricCard label="Last prediction" loading={recent.loading && online && dbOk} value={latest ? fmtRelative(latest.created_utc) : "—"}
          sub={latest ? fmtDateTime(latest.created_utc) : "No stored predictions"} detail={latest ? `Record #${latest.id}` : undefined} />
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Panel title="Reconstruction error" eyebrow="GET /history"
          subtitle={items.length ? `Latest ${fmtInt(timeline.length)} of ${fmtInt(total ?? items.length)} stored records, oldest to newest. A record above the threshold is flagged as an anomaly.` : "Stored predictions from the API's history"}
          actions={items.length > 0 && (
            <label className="flex items-center gap-2 text-xs text-ink-muted">Records
              <select className="select h-8 w-auto py-1 text-xs" value={windowSize} onChange={(e) => setWindowSize(Number(e.target.value))} aria-label="Number of records shown">
                {WINDOWS.map((w) => <option key={w} value={w}>Last {w}</option>)}
              </select>
            </label>)}>
          {recent.loading && online && dbOk ? <LoadingState label="Loading stored predictions" height={340} /> : recent.error ? (
            <ErrorState error={recent.error} context="GET /history" onRetry={recent.reload} />
          ) : !online ? (
            <EmptyState icon={<Activity className="h-5 w-5" />} title="Waiting for the API" description="Stored predictions appear once the API is reachable." />
          ) : !dbOk ? (
            <EmptyState icon={<Database className="h-5 w-5" />} title="Prediction history unavailable" description={status.health?.database.reason ?? undefined} />
          ) : timeline.length ? (
            <ReconstructionErrorChart points={timeline} title="Stored predictions" height={320} showBrush xAxisLabel="Stored record ID (chronological)" />
          ) : (
            <EmptyState icon={<Workflow className="h-5 w-5" />} title="No predictions stored yet"
              description="Score samples on the Predictions page or replay a held-out file in Live Monitor. Every API prediction is stored and appears here."
              actions={<><Link to="/predictions" className="btn-primary">Open Predictions</Link><Link to="/monitor" className="btn-secondary">Live Monitor</Link></>} />
          )}
        </Panel>
        <SystemHealthPanel checks={checks} note={status.modelReady && status.threshold !== null
          ? `Each sample is scored by its mean squared reconstruction error over the ${status.featureColumns.length} scaled features; above ${fmtNum(status.threshold)} it is flagged. The score is not a fault probability.`
          : undefined} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
        <Panel title="Recent predictions" subtitle="Newest stored records" bodyClassName="px-0 pb-0"
          actions={<Link to="/history" className="btn-ghost btn-sm">View all predictions<ArrowRight className="h-3.5 w-3.5" aria-hidden /></Link>}>
          {recent.loading && online && dbOk ? <div className="px-5 pb-5"><SkeletonRows rows={6} cols={5} /></div>
            : items.length ? <div className="border-t border-line"><PredictionTable items={items.slice(0, 8)} caption="Recent stored predictions" dense /></div>
              : <div className="px-5 pb-5">{!online ? <EmptyState compact title="Waiting for the API" description="Stored predictions are listed once the API is reachable." />
                : !dbOk ? <EmptyState compact title="Prediction history unavailable" description={status.health?.database.reason ?? undefined} />
                  : recent.error ? <ErrorState error={recent.error} context="GET /history" onRetry={recent.reload} />
                    : <EmptyState compact title="No predictions yet" description="Stored predictions will be listed here." />}</div>}
        </Panel>
        <Panel title="Sensor contributions"
          subtitle={items.length ? (rank === "top1"
            ? `How often each sensor had the largest share of a record's reconstruction error (latest ${fmtInt(items.length)} records)`
            : `Average share of the reconstruction error when the sensor is in a record's top ${topK} (latest ${fmtInt(items.length)} records)`) : "From stored predictions"}
          actions={items.length > 0 && <Tabs idPrefix="overview-rank" label="Ranking metric" value={rank} onChange={setRank}
            items={[{ id: "top1", label: "#1 count" }, { id: "share", label: "Mean share" }]} />}>
          {contributors.length ? (
            <>
              <SensorContributionChart format={rank === "top1" ? "count" : "share"} valueLabel={rank === "top1" ? "Records where the sensor ranked #1" : "Mean share of squared error"}
                data={contributors.map((c) => ({ feature: c.feature, value: rank === "top1" ? c.topOneCount : c.meanShare, detail: `in a top-${topK} list ${c.appearances}×` }))} />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line/60 pt-3">
                <p className="text-2xs leading-relaxed text-ink-faint">Shows where the reconstruction deviates most — not which sensor caused an anomaly.</p>
                <Link to="/sensors" className="btn-ghost btn-sm"><Radar className="h-3.5 w-3.5" aria-hidden />Sensor Explorer</Link>
              </div>
            </>
          ) : !online ? <EmptyState compact title="Waiting for the API" description="Contributions come from stored predictions." />
            : <EmptyState compact title="No contributions yet" description="Contributions are returned with every stored prediction." />}
        </Panel>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <ModelDetailsPanel />
        <Panel title="Latest evaluation" eyebrow="GET /metrics" subtitle="Saved report on synthetic anomalies, not real plant faults"
          actions={<Link to="/evaluation" className="btn-ghost btn-sm"><FlaskConical className="h-3.5 w-3.5" aria-hidden />Open evaluation</Link>}>
          {metrics.loading || checking ? <SkeletonRows rows={3} cols={2} /> : metrics.error ? <ErrorState error={metrics.error} context="GET /metrics" onRetry={metrics.reload} />
            : report ? (
              <div className="space-y-5">
              <dl>
                {[
                  { k: "Generated", v: fmtDateTime(report.generated_utc) },
                  { k: "Source", v: <span className="font-mono text-xs">{report.source}</span> },
                  ...(typeof report.metrics.clean_false_alarm_rate === "number" ? [{ k: "Clean false-alarm rate", v: <span className="tabular">{fmtPct(report.metrics.clean_false_alarm_rate, 2)}</span> }] : []),
                  ...(report.model_id ? [{ k: "Model ID", v: <span className="font-mono text-xs">{report.model_id}</span> }] : []),
                ].map((r) => (
                  <div key={r.k} className="flex min-w-0 items-baseline justify-between gap-4 border-b border-line/60 py-2.5 last:border-b-0">
                    <dt className="shrink-0 text-xs text-ink-muted">{r.k}</dt><dd className="min-w-0 truncate text-right text-[0.8125rem] text-ink">{r.v}</dd>
                  </div>
                ))}
              </dl>
              {detectorRows.length > 0 && (
                <section aria-label="Detection at the saved operating point">
                  <h3 className="mb-2 text-xs font-semibold text-ink">Detection at the saved operating point</h3>
                  <DetectorSummaryList rows={detectorRows} families={familyCount} compact />
                </section>
              )}
              </div>
            ) : <EmptyState compact icon={<FlaskConical className="h-5 w-5" />} title="No evaluation report yet"
              description={metrics.data && !metrics.data.available ? metrics.data.reason : "The API is not reachable."} />}
        </Panel>
      </div>
    </div>
  );
}

/** "calibrated: target FPR 0.01 on 96000 calibration-normal rows" → "Target false-alarm rate 1% on 96,000 calibration rows".
 *  Any other wording is shown unchanged. */
function describeThresholdSource(source: string): string {
  const m = /target FPR ([\d.]+) on (\d+) calibration/i.exec(source);
  return m ? `Target false-alarm rate ${fmtPct(Number(m[1]), Number.isInteger(Number((Number(m[1]) * 100).toFixed(6))) ? 0 : 1)} on ${fmtInt(Number(m[2]))} calibration rows` : source;
}
