import { ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import { Panel, StatusIcon, type Tone } from "../ui/primitives";

export interface HealthCheck {
  label: string;
  /** "checking" while the first answer is pending; ok/warn/danger/neutral reflect the verified state. */
  tone: Tone | "checking";
  state: string;
  detail: string;
  to: string;
}

/**
 * Real status of the four things the dashboard depends on. A check is green only when the API has
 * confirmed it; unknown states stay grey and failures are shown as failures.
 */
export function SystemHealthPanel({ checks, note }: { checks: HealthCheck[]; note?: string }) {
  return (
    <Panel title="System health" subtitle={note ?? "Verified against the API on every refresh"}>
      <ul className="-mx-2 space-y-0.5">
        {checks.map((c) => (
          <li key={c.label}>
            <Link to={c.to} className="group flex items-center gap-3 rounded-control px-2 py-2.5 transition-colors hover:bg-surface-3/60">
              <StatusIcon tone={c.tone} />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="text-[0.8125rem] text-ink">{c.label}</span>
                  <span className={c.tone === "ok" ? "text-xs font-medium text-ok" : c.tone === "danger" ? "text-xs font-medium text-danger" : c.tone === "warn" ? "text-xs font-medium text-warn" : "text-xs text-ink-faint"}>{c.state}</span>
                </span>
                <span className="block truncate text-xs text-ink-faint" title={c.detail}>{c.detail}</span>
              </span>
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-ink-faint opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
