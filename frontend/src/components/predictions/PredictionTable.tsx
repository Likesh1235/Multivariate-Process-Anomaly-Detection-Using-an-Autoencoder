import clsx from "clsx";
import { Maximize2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { HistoryItem } from "../../lib/api/types";
import { fmtDateTime, fmtNum, fmtPct, fmtRatio, fmtRelative, shortId } from "../../lib/format";
import { AnomalyBadge, KeyValueList, ThresholdBar } from "../ui/primitives";
import { ContributionList } from "./ContributionList";
import { useMediaQuery } from "../../hooks/useMediaQuery";

function sourceLabel(it: HistoryItem): string {
  return it.sample_id ?? `request ${shortId(it.request_id)} · sample ${it.sample_index + 1}`;
}

/**
 * Stored predictions (GET /history items) as a table on wide screens and a card list on phones.
 * Each record can be opened in a detail dialog with its full values and top contributors.
 */
export function PredictionTable({ items, caption, showModel, showContributors, dense }: {
  items: HistoryItem[]; caption: string; showModel?: boolean; showContributors?: boolean; dense?: boolean;
}) {
  const [open, setOpen] = useState<HistoryItem | null>(null);
  const wide = useMediaQuery("(min-width: 768px)");
  return (
    <>
      {wide ? (
      <div>
        <div className="table-shell rounded-none border-0" role="region" aria-label={caption} tabIndex={0}>
          <table className="data-table">
            <caption className="sr-only">{caption}</caption>
            <thead>
              <tr>
                <th scope="col">Record</th><th scope="col">Time</th><th scope="col">Sample / source</th>
                <th scope="col" className="text-right">{dense ? "Error" : "Reconstruction error"}</th><th scope="col">vs threshold</th>
                <th scope="col">Status</th>{showContributors && <th scope="col">Top contributors</th>}{showModel && <th scope="col">Model</th>}
                <th scope="col"><span className="sr-only">Inspect</span></th>
              </tr>
            </thead>
            <tbody>
              {items.map((it) => (
                <tr key={it.id} className={clsx(dense && "[&>td]:px-3 [&>td]:py-2")}>
                  <td className="num text-ink-muted">#{it.id}</td>
                  <td className="whitespace-nowrap text-xs text-ink-muted" title={fmtDateTime(it.created_utc)}>
                    {dense ? fmtRelative(it.created_utc) : fmtDateTime(it.created_utc)}
                  </td>
                  <td className={dense ? "max-w-[170px]" : "max-w-[240px]"}><span className="block truncate font-mono text-2xs text-ink-muted" title={sourceLabel(it)}>{sourceLabel(it)}</span></td>
                  <td className={clsx("num text-right font-medium", it.is_anomaly ? "text-danger" : "text-ink")}>{fmtNum(it.reconstruction_error)}</td>
                  <td>
                    <span className="flex items-center gap-2" title={`threshold ${fmtNum(it.threshold)}`}>
                      <ThresholdBar error={it.reconstruction_error} threshold={it.threshold} compact />
                      <span className="num text-xs text-ink-muted">{fmtRatio(it.reconstruction_error / it.threshold)}</span>
                    </span>
                  </td>
                  <td><AnomalyBadge isAnomaly={it.is_anomaly} /></td>
                  {showContributors && (
                    <td>
                      <span className="flex gap-1">
                        {it.top_features.slice(0, 2).map((c) => <span key={c.feature} className="chip" title={`squared error ${fmtNum(c.squared_error)}`}>{c.feature} <span className="text-ink-faint">{fmtPct(c.share, 0)}</span></span>)}
                        {it.top_features.length === 0 && <span className="text-2xs text-ink-faint">—</span>}
                      </span>
                    </td>
                  )}
                  {showModel && <td className="font-mono text-2xs text-ink-faint">{it.model_id ?? "—"}</td>}
                  <td className="text-right">
                    <button type="button" className="btn-ghost btn-sm" onClick={() => setOpen(it)} aria-label={`Inspect record ${it.id}`}>
                      <Maximize2 className="h-3.5 w-3.5" aria-hidden />{!dense && <span className="hidden lg:inline">Inspect</span>}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      ) : (
      /* Phones: one card per record, every value visible without horizontal scrolling. */
      <ul className="divide-y divide-line" aria-label={caption}>
        {items.map((it) => (
          <li key={it.id}>
            <button type="button" onClick={() => setOpen(it)} className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-3/60"
              aria-label={`Inspect record ${it.id}`}>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 text-xs"><span className="num text-ink-muted">#{it.id}</span><AnomalyBadge isAnomaly={it.is_anomaly} /></p>
                <p className="mt-1 truncate font-mono text-2xs text-ink-faint">{sourceLabel(it)}</p>
              </div>
              <div className="text-right">
                <p className={clsx("num font-medium", it.is_anomaly ? "text-danger" : "text-ink")}>{fmtNum(it.reconstruction_error)}</p>
                <p className="text-2xs text-ink-faint">{fmtRelative(it.created_utc)}</p>
              </div>
            </button>
          </li>
        ))}
      </ul>
      )}
      {open && <RecordDialog item={open} onClose={() => setOpen(null)} />}
    </>
  );
}

/** Modal with every stored field of one prediction record (Escape or the close button closes it). */
export function RecordDialog({ item, onClose }: { item: HistoryItem; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); previous?.focus?.(); };
  }, [onClose]);
  const titleId = `record-${item.id}-title`;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-6">
      <div className="absolute inset-0 bg-canvas/75 backdrop-blur-[2px]" onClick={onClose} aria-hidden />
      <div role="dialog" aria-modal="true" aria-labelledby={titleId}
        className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-panel border border-line bg-surface-2 shadow-pop sm:rounded-panel">
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <p className="eyebrow">Stored prediction</p>
            <h2 id={titleId} className="mt-0.5 flex items-center gap-2 text-base text-ink">Record #{item.id} <AnomalyBadge isAnomaly={item.is_anomaly} /></h2>
          </div>
          <button ref={closeRef} type="button" className="btn-icon -mr-2" onClick={onClose} aria-label="Close record details"><X className="h-4 w-4" aria-hidden /></button>
        </div>
        <div className="space-y-5 px-5 py-4">
          <div>
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-xs text-ink-muted">Reconstruction error</p>
              <p className={clsx("text-xl font-semibold tabular", item.is_anomaly ? "text-danger" : "text-ink")}>{fmtNum(item.reconstruction_error)}</p>
            </div>
            <div className="mt-2"><ThresholdBar error={item.reconstruction_error} threshold={item.threshold} /></div>
            <p className="mt-1.5 flex justify-between text-2xs text-ink-faint">
              <span>0</span><span className="text-warn">threshold {fmtNum(item.threshold)}</span><span>2 × threshold</span>
            </p>
            <p className="mt-2 text-xs text-ink-muted">
              {fmtRatio(item.reconstruction_error / item.threshold)} the calibrated threshold — {item.is_anomaly ? "above it, so the record was flagged." : "at or below it, so the record was not flagged."}
            </p>
          </div>
          <KeyValueList items={[
            { label: "Time", value: fmtDateTime(item.created_utc) },
            { label: "Sample ID", value: item.sample_id ?? "—", mono: true, title: item.sample_id ?? undefined },
            { label: "Request", value: item.request_id, mono: true, title: item.request_id },
            { label: "Position in request", value: `sample ${item.sample_index + 1}` },
            { label: "Model ID", value: item.model_id ?? "—", mono: true },
          ]} />
          <div>
            <p className="mb-2 text-xs font-medium text-ink">Top contributing sensors</p>
            <ContributionList items={item.top_features} />
            <p className="mt-2 text-2xs leading-relaxed text-ink-faint">
              Share of this record's squared reconstruction error ({item.top_features.length} largest returned by the API{item.top_features.length ? `; ${fmtPct(item.top_features.reduce((s, c) => s + c.share, 0))} of the total` : ""}).
              They show where the reconstruction deviates, not a verified cause.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
