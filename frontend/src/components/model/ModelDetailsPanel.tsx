import { ChevronDown, Cpu } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useStatus } from "../../state/StatusContext";
import { MODEL_STATUS_LABELS } from "../../lib/api/types";
import { fmtDateTime, fmtInt, fmtNum } from "../../lib/format";
import { Badge, EmptyState, KeyValueList, Panel, Skeleton } from "../ui/primitives";
import { ErrorState } from "../ui/ErrorState";

type Item = { label: string; value: ReactNode; mono?: boolean; title?: string };

/** Technical model card from GET /model/status. Only fields present in the response are shown. */
export function ModelDetailsPanel() {
  const { modelStatus, modelStatusError, connection, refresh } = useStatus();
  const title = "Model details";
  if (connection === "checking" && !modelStatus) {
    return <Panel title={title}><div className="space-y-3"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-4 w-1/2" /><Skeleton className="h-4 w-3/4" /></div></Panel>;
  }
  if (!modelStatus) {
    return <Panel title={title}><ErrorState error={modelStatusError} context="GET /model/status" onRetry={() => void refresh()} /></Panel>;
  }
  const m = modelStatus.metadata ?? {};
  const settings = m.settings as Record<string, unknown> | undefined;
  const ts = m.training_summary as Record<string, unknown> | undefined;
  const nFeatures = modelStatus.feature_schema.n_features;
  const main: Item[] = [];
  if (modelStatus.model_id) main.push({ label: "Model ID", value: modelStatus.model_id, mono: true });
  main.push({ label: "Input features", value: fmtInt(nFeatures), mono: true });
  if (settings && Array.isArray(settings.hidden_layers) && typeof settings.bottleneck === "number") {
    const h = settings.hidden_layers as number[];
    main.push({ label: "Architecture", value: [nFeatures, ...h, settings.bottleneck, ...[...h].reverse(), nFeatures].join(" → "), mono: true });
  }
  if (m.score) main.push({ label: "Anomaly score", value: m.score, title: m.score });
  if (typeof m.threshold === "number") main.push({ label: "Calibrated threshold", value: fmtNum(m.threshold), mono: true });
  if (m.threshold_source) main.push({ label: "Threshold source", value: m.threshold_source, title: m.threshold_source });
  if (modelStatus.loaded_utc) main.push({ label: "Loaded by API", value: fmtDateTime(modelStatus.loaded_utc) });

  const more: Item[] = [];
  if (ts && typeof ts.best_epoch === "number") more.push({ label: "Best epoch", value: `${ts.best_epoch}${typeof ts.epochs_run === "number" ? ` of ${ts.epochs_run} run` : ""}`, mono: true });
  if (ts && typeof ts.best_val_loss === "number") more.push({ label: "Best validation loss", value: fmtNum(ts.best_val_loss), mono: true });
  if (ts && typeof ts.n_parameters === "number") more.push({ label: "Trainable parameters", value: fmtInt(ts.n_parameters), mono: true });
  if (typeof m.n_fit_rows === "number") more.push({ label: "Training rows", value: fmtInt(m.n_fit_rows), mono: true });
  if (typeof m.n_calibration_rows === "number") more.push({ label: "Calibration rows", value: fmtInt(m.n_calibration_rows), mono: true });
  if (m.preprocessing?.method) more.push({ label: "Scaling", value: m.preprocessing.method, mono: true });
  if (m.created_utc) more.push({ label: "Trained (artifact created)", value: fmtDateTime(m.created_utc) });

  return (
    <Panel title={title} eyebrow="GET /model/status"
      actions={<Badge tone={modelStatus.available ? "ok" : "warn"} dot>{MODEL_STATUS_LABELS[modelStatus.status] ?? modelStatus.status}</Badge>}>
      {!modelStatus.available && (
        <p className="mb-3 text-xs leading-relaxed text-ink-muted">{modelStatus.reason ?? "The model is not ready."}</p>
      )}
      {main.length > 1 ? <KeyValueList items={main} /> : (
        <EmptyState compact icon={<Cpu className="h-5 w-5" />} title="No model metadata"
          description="The API has no loaded model artifact to describe yet." />
      )}
      {more.length > 0 && (
        <details className="group mt-2 border-t border-line/60 pt-2">
          <summary className="flex cursor-pointer list-none items-center justify-between rounded-control py-1.5 text-xs font-medium text-ink-muted hover:text-ink [&::-webkit-details-marker]:hidden">
            Training details
            <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" aria-hidden />
          </summary>
          <KeyValueList items={more} />
        </details>
      )}
      <p className="mt-3 text-2xs text-ink-faint">All saved metadata: <Link className="link" to="/settings">Settings</Link></p>
    </Panel>
  );
}
