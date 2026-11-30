import clsx from "clsx";
import { useStatus } from "../../state/StatusContext";
import { MODEL_STATUS_LABELS } from "../../lib/api/types";
import { StatusDot, Tooltip, type Tone } from "../ui/primitives";

export interface Pill {
  key: "api" | "model" | "db";
  label: string;
  value: string;
  tone: Tone | "checking";
  title: string;
  /** Model only: values reported by GET /model/status when the model is ready. */
  extra?: { threshold: number; modelId: string | null };
}

/** Derives every status from real API responses. Nothing is green until /health has answered. */
export function useStatusPills(): Pill[] {
  const { connection, health, healthError, lastChecked, healthLatencyMs, threshold, modelStatus } = useStatus();
  const checked = lastChecked ? `Last checked ${lastChecked.toLocaleTimeString()}` : "Not checked yet";
  const latency = healthLatencyMs !== null ? `, ${Math.round(healthLatencyMs)} ms` : "";
  const api: Pill = connection === "checking"
    ? { key: "api", label: "API", value: "Checking…", tone: "checking", title: "Waiting for the first /health response" }
    : connection === "online"
      ? { key: "api", label: "API", value: "Connected", tone: "ok", title: `GET /health answered (API v${health?.api_version}${latency}). ${checked}` }
      : { key: "api", label: "API", value: healthError?.kind === "timeout" ? "Timed out" : "Unreachable", tone: "danger", title: `${healthError?.message ?? "No response"}. ${checked}` };
  const model: Pill = !health
    ? { key: "model", label: "Model", value: "Unknown", tone: "neutral", title: "Model state is unknown until the API answers" }
    : health.model.available
      ? {
        key: "model", label: "Model", value: "Ready", tone: "ok", title: "Model loaded, schema validated and threshold calibrated",
        extra: threshold !== null ? { threshold, modelId: modelStatus?.model_id ?? null } : undefined,
      }
      : { key: "model", label: "Model", value: MODEL_STATUS_LABELS[health.model.status] ?? health.model.status, tone: "warn", title: health.model.reason ?? health.model.status };
  const db: Pill = !health
    ? { key: "db", label: "History", value: "Unknown", tone: "neutral", title: "History database state is unknown until the API answers" }
    : health.database.available
      ? { key: "db", label: "History", value: "Available", tone: "ok", title: "Prediction history database reachable" }
      : { key: "db", label: "History", value: "Unavailable", tone: "warn", title: health.database.reason ?? "History database unavailable" };
  return [api, model, db];
}

/** Compact status indicators for the header (API · Model · History). The text is always visible; tooltips add detail. */
export function StatusPills({ className }: { className?: string }) {
  const pills = useStatusPills();
  return (
    <ul aria-label="System status" className={clsx("flex items-center gap-1", className)}>
      {pills.map((p) => (
        <li key={p.key}>
          <Tooltip align="end" label={p.title}>
            <span tabIndex={0} className={clsx("flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
              p.tone === "danger" ? "border-danger/40 bg-danger/[0.08]" : p.tone === "warn" ? "border-warn/40 bg-warn/[0.08]" : "border-line bg-surface-2")}>
              <StatusDot tone={p.tone} />
              <span className="text-ink-faint">{p.label}</span>
              <span className="font-medium text-ink" data-testid={`status-${p.key}`}>{p.value}</span>
            </span>
          </Tooltip>
        </li>
      ))}
    </ul>
  );
}
