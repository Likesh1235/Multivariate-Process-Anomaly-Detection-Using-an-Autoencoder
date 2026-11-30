import clsx from "clsx";
import { AlertTriangle, CheckCircle2, CircleDashed, Info, Loader2, XCircle } from "lucide-react";
import { forwardRef, useId, useState, type ButtonHTMLAttributes, type ReactNode } from "react";

// ------------------------------------------------------------------ Page header
/** Page title block: the single <h1> of each page, its purpose, and page-level actions. */
export function PageHeader({ title, description, actions, meta }: {
  title: string; description?: ReactNode; actions?: ReactNode; meta?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0 max-w-3xl">
        <h1 className="text-[1.375rem] font-semibold leading-tight tracking-[-0.018em] text-ink sm:text-[1.5rem]">{title}</h1>
        {description && <p className="mt-1.5 text-[0.8125rem] leading-relaxed text-ink-muted">{description}</p>}
        {meta && <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-faint">{meta}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

// ------------------------------------------------------------------ Panel
export function Panel({ title, subtitle, actions, children, className, bodyClassName, eyebrow, id, divided }: {
  title?: ReactNode; subtitle?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string;
  bodyClassName?: string; eyebrow?: string; id?: string; divided?: boolean;
}) {
  const headingId = useId();
  return (
    <section className={clsx("panel min-w-0", className)} aria-labelledby={title ? headingId : undefined} id={id}>
      {(title || actions) && (
        <header className={clsx("panel-header", divided && "border-b border-line pb-4")}>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {title && <h2 id={headingId} className="panel-title">{title}</h2>}
              {eyebrow && <span className="source-tag" title="Data source">{eyebrow}</span>}
            </div>
            {subtitle && <p className="panel-subtitle">{subtitle}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={clsx(title || actions ? "px-5 pb-5" : "p-5", bodyClassName)}>{children}</div>
    </section>
  );
}

// ------------------------------------------------------------------ Button
type Variant = "primary" | "secondary" | "ghost" | "danger";
export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant; size?: "sm" | "md"; icon?: ReactNode; loading?: boolean;
}
// Literal class names: Tailwind only generates classes it can find verbatim in the source, so a template
// string like `btn-${variant}` would silently drop btn-ghost / btn-danger from the build.
const VARIANT_CLASS: Record<Variant, string> = {
  primary: "btn-primary", secondary: "btn-secondary", ghost: "btn-ghost", danger: "btn-danger",
};
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "secondary", size = "md", icon, loading, children, className, disabled, type = "button", ...rest }, ref,
) {
  return (
    <button ref={ref} type={type} disabled={disabled || loading} aria-busy={loading || undefined}
      className={clsx(VARIANT_CLASS[variant], size === "sm" && "btn-sm", className)} {...rest}>
      {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  );
});

// ------------------------------------------------------------------ Tooltip (supplementary; never the only copy of information)
export function Tooltip({ label, children, side = "bottom", align = "center", className }: {
  label: ReactNode; children: ReactNode; side?: "bottom" | "right" | "top"; align?: "center" | "end"; className?: string;
}) {
  return (
    <span className={clsx("group/tip relative inline-flex", className)}>
      {children}
      <span aria-hidden className={clsx(
        // display:none until hover/focus, so a hidden tooltip can never widen the page.
        "pointer-events-none absolute z-50 hidden w-max max-w-[260px] rounded-md bg-surface-3 px-2 py-1 text-left text-xs font-medium leading-snug text-ink shadow-pop",
        "group-hover/tip:block group-focus-within/tip:block",
        side === "bottom" && "top-full mt-1.5", side === "top" && "bottom-full mb-1.5",
        (side === "bottom" || side === "top") && (align === "end" ? "right-0" : "left-1/2 -translate-x-1/2"),
        side === "right" && "left-full top-1/2 ml-2 -translate-y-1/2",
      )}>{label}</span>
    </span>
  );
}

// ------------------------------------------------------------------ Badge / status
export type Tone = "ok" | "warn" | "danger" | "info" | "neutral" | "accent";
const TONE_CLASSES: Record<Tone, string> = {
  ok: "bg-ok/[0.12] text-ok",
  warn: "bg-warn/[0.12] text-warn",
  danger: "bg-danger/[0.12] text-danger",
  info: "bg-info/[0.12] text-info",
  accent: "bg-accent/[0.12] text-accent",
  neutral: "bg-surface-3 text-ink-muted",
};
export const DOT: Record<Tone, string> = {
  ok: "bg-ok", warn: "bg-warn", danger: "bg-danger", info: "bg-info", accent: "bg-accent", neutral: "bg-ink-faint",
};

export function Badge({ tone = "neutral", children, dot, className, title }: {
  tone?: Tone; children: ReactNode; dot?: boolean; className?: string; title?: string;
}) {
  return (
    <span title={title} className={clsx("inline-flex items-center gap-1.5 whitespace-nowrap rounded-[6px] px-2 py-0.5 text-xs font-medium", TONE_CLASSES[tone], className)}>
      {dot && <span className={clsx("h-1.5 w-1.5 rounded-full", DOT[tone])} aria-hidden />}
      {children}
    </span>
  );
}

export function AnomalyBadge({ isAnomaly }: { isAnomaly: boolean }) {
  // Coral is reserved for anomalies/errors, green for normal; amber marks the alarm threshold.
  return isAnomaly
    ? <Badge tone="danger" dot>Anomaly</Badge>
    : <Badge tone="ok" dot>Normal</Badge>;
}

export function StatusIcon({ tone, className }: { tone: Tone | "checking"; className?: string }) {
  const cls = clsx("h-4 w-4 shrink-0", className);
  if (tone === "checking") return <Loader2 className={clsx(cls, "animate-spin text-ink-faint")} aria-hidden />;
  if (tone === "ok") return <CheckCircle2 className={clsx(cls, "text-ok")} aria-hidden />;
  if (tone === "warn") return <AlertTriangle className={clsx(cls, "text-warn")} aria-hidden />;
  if (tone === "danger") return <XCircle className={clsx(cls, "text-danger")} aria-hidden />;
  if (tone === "info" || tone === "accent") return <Info className={clsx(cls, "text-info")} aria-hidden />;
  return <CircleDashed className={clsx(cls, "text-ink-faint")} aria-hidden />;
}

/** A coloured state dot; pulses only for "checking" (respects reduced motion via the global rule). */
export function StatusDot({ tone, className }: { tone: Tone | "checking"; className?: string }) {
  if (tone === "checking") return <span className={clsx("h-2 w-2 shrink-0 animate-pulse rounded-full bg-ink-faint", className)} aria-hidden />;
  return (
    <span className={clsx("relative flex h-2 w-2 shrink-0", className)} aria-hidden>
      <span className={clsx("absolute inset-0 rounded-full opacity-25", DOT[tone])} style={{ transform: "scale(1.9)" }} />
      <span className={clsx("relative h-2 w-2 rounded-full", DOT[tone])} />
    </span>
  );
}

// ------------------------------------------------------------------ Metric readouts
const VALUE_TONE: Record<Tone, string> = {
  ok: "text-ink", warn: "text-warn", danger: "text-danger", info: "text-ink", accent: "text-ink", neutral: "text-ink",
};

/**
 * KPI card: label, value, supporting line. State is shown by a small status chip or dot (and by colour on the
 * value only for warning/danger), never by tinting the whole card.
 */
export function MetricCard({ label, value, unit, hint, tone = "neutral", status, sub, detail, loading, icon }: {
  label: string; value: ReactNode; unit?: string; hint?: string; tone?: Tone; status?: ReactNode; sub?: ReactNode; detail?: ReactNode; loading?: boolean; icon?: ReactNode;
}) {
  return (
    <div className="panel flex min-w-0 flex-col px-4 py-3.5">
      <div className="flex min-h-[1.25rem] flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <p className="flex min-w-0 items-center gap-1.5 whitespace-nowrap text-xs font-medium text-ink-muted">
          {icon && <span className="text-ink-faint" aria-hidden>{icon}</span>}
          <span>{label}</span>{hint && <InfoTip text={hint} />}
        </p>
        {status}
      </div>
      {loading ? <div className="skeleton mt-2.5 h-7 w-24" role="status" aria-label="Loading" /> : (
        <p className={clsx("mt-2 flex min-w-0 items-baseline gap-1 text-[1.5rem] font-semibold leading-none tracking-[-0.02em] tabular", VALUE_TONE[tone])}>
          <span className="truncate">{value}</span>{unit && <span className="text-xs font-medium tracking-normal text-ink-muted">{unit}</span>}
        </p>
      )}
      {sub && <p className="mt-2 line-clamp-2 break-words text-xs text-ink-muted sm:line-clamp-none sm:truncate">{sub}</p>}
      {detail && <p className="mt-0.5 line-clamp-2 break-words text-2xs text-ink-faint sm:line-clamp-none sm:truncate">{detail}</p>}
    </div>
  );
}

/**
 * Compact readout used inside summary strips (<Readouts>). Kept for pages that show several related numbers
 * side by side; the Overview uses MetricCard.
 */
export function MetricTile({ label, value, unit, hint, tone = "neutral", icon, footnote, loading, cell }: {
  label: string; value: ReactNode; unit?: string; hint?: string; tone?: Tone; icon?: ReactNode; footnote?: ReactNode; loading?: boolean; cell?: boolean;
}) {
  return (
    <div className={clsx(cell ? "readout-cell" : "panel px-4 py-3.5")}>
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
          {tone !== "neutral" && <span className={clsx("h-1.5 w-1.5 rounded-full", DOT[tone])} aria-hidden />}
          {label}{hint && <InfoTip text={hint} />}
        </p>
        {icon && <span className="text-ink-faint" aria-hidden>{icon}</span>}
      </div>
      {loading ? <div className="skeleton mt-2 h-7 w-24" aria-label="Loading" /> : (
        <p className={clsx("mt-1.5 flex items-baseline gap-1 text-[1.25rem] font-semibold leading-tight tracking-[-0.015em] tabular", VALUE_TONE[tone])}>
          {value}{unit && <span className="text-xs font-medium text-ink-muted">{unit}</span>}
        </p>
      )}
      {footnote && <p className="mt-1 truncate text-xs text-ink-faint">{footnote}</p>}
    </div>
  );
}

/** A joined strip of readouts separated by hairlines (pass <MetricTile cell /> children). */
export function Readouts({ children, className, label }: { children: ReactNode; className?: string; label?: string }) {
  return <div role="group" aria-label={label} className={clsx("readouts", className)}>{children}</div>;
}

// ------------------------------------------------------------------ Info tooltip (explains a term)
export function InfoTip({ text, label = "More information" }: { text: string; label?: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline-flex normal-case tracking-normal">
      <button type="button" aria-label={label} aria-describedby={open ? id : undefined}
        className="rounded-full text-ink-faint hover:text-accent focus-visible:text-accent"
        onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}
        onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}>
        <Info className="h-3 w-3" aria-hidden />
      </button>
      {open && (
        <span role="tooltip" id={id} className="absolute left-1/2 top-full z-40 mt-1.5 w-64 -translate-x-1/2 rounded-control bg-surface-3 px-3 py-2 text-xs font-normal leading-relaxed text-ink shadow-pop">
          {text}
        </span>
      )}
    </span>
  );
}

// ------------------------------------------------------------------ Empty / loading / banner
export function EmptyState({ icon, title, description, actions, compact }: {
  icon?: ReactNode; title: string; description?: ReactNode; actions?: ReactNode; compact?: boolean;
}) {
  return (
    <div className={clsx("flex flex-col items-center justify-center rounded-panel border border-dashed border-line-strong/80 text-center", compact ? "px-4 py-6" : "grid-bg px-6 py-12")}>
      {icon && <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-[10px] border border-line bg-surface-3 text-ink-muted" aria-hidden>{icon}</div>}
      <p className="text-[0.875rem] font-semibold text-ink">{title}</p>
      {description && <div className="mt-1 max-w-md text-xs leading-relaxed text-ink-muted">{description}</div>}
      {actions && <div className="mt-4 flex flex-wrap justify-center gap-2">{actions}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx("skeleton", className)} aria-hidden />;
}

export function SkeletonRows({ rows = 6, cols = 6 }: { rows?: number; cols?: number }) {
  return (
    <div role="status" aria-label="Loading" className="space-y-2.5 p-3">
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="flex gap-3">
          {Array.from({ length: cols }, (_, c) => <Skeleton key={c} className="h-4 flex-1" />)}
        </div>
      ))}
    </div>
  );
}

/** Loading placeholder for a chart or panel body of a known height. */
export function LoadingState({ label = "Loading", height = 240 }: { label?: string; height?: number }) {
  return (
    <div role="status" aria-label={label} className="flex flex-col justify-end gap-2 rounded-panel border border-line/60 p-4" style={{ height }}>
      <div className="flex flex-1 items-end gap-1.5">
        {[42, 58, 36, 64, 50, 72, 46, 60, 40, 54, 66, 48].map((h, i) => <div key={i} className="skeleton flex-1" style={{ height: `${h}%` }} aria-hidden />)}
      </div>
      <p className="text-center text-2xs text-ink-faint">{label}…</p>
    </div>
  );
}

const BANNER_CLASSES: Record<Tone, string> = {
  ok: "border-ok/30 bg-ok/[0.06]",
  warn: "border-warn/35 bg-warn/[0.07]",
  danger: "border-danger/40 bg-danger/[0.07]",
  info: "border-line bg-surface-2",
  accent: "border-accent/30 bg-accent/[0.05]",
  neutral: "border-line bg-surface-2",
};

export function Banner({ tone, title, children, actions }: { tone: Tone; title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={clsx("flex flex-wrap items-start gap-3 rounded-panel border px-4 py-3", BANNER_CLASSES[tone])}>
      <StatusIcon tone={tone} className="mt-0.5" />
      <div className="min-w-0 flex-1">
        <p className="text-[0.8125rem] font-semibold text-ink">{title}</p>
        {children && <div className="mt-0.5 text-xs leading-relaxed text-ink-muted">{children}</div>}
      </div>
      {actions && <div className="flex shrink-0 gap-2">{actions}</div>}
    </div>
  );
}

// ------------------------------------------------------------------ Key/value list
export function KeyValueList({ items, columns = 1 }: { items: { label: string; value: ReactNode; mono?: boolean; title?: string }[]; columns?: 1 | 2 }) {
  return (
    <dl className={clsx("grid gap-x-8", columns === 2 && "sm:grid-cols-2")}>
      {items.map((it) => (
        <div key={it.label} className="flex min-w-0 items-baseline justify-between gap-4 border-b border-line/60 py-2.5 last:border-b-0">
          <dt className="shrink-0 text-xs text-ink-muted">{it.label}</dt>
          <dd title={it.title} className={clsx("min-w-0 truncate text-right text-[0.8125rem] text-ink", it.mono && "font-mono text-xs")}>{it.value}</dd>
        </div>
      ))}
    </dl>
  );
}

// ------------------------------------------------------------------ Switch
export function Switch({ checked, onChange, label, description, disabled }: {
  checked: boolean; onChange: (v: boolean) => void; label: string; description?: string; disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex items-center gap-2.5">
      <button id={id} type="button" role="switch" aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)}
        className={clsx("relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors disabled:opacity-40",
          checked ? "border-accent/60 bg-accent/30" : "border-line-strong bg-surface-3")}>
        <span className={clsx("inline-block h-3.5 w-3.5 rounded-full transition-transform", checked ? "translate-x-[18px] bg-accent" : "translate-x-[3px] bg-ink-faint")} />
        <span className="sr-only">{label}</span>
      </button>
      <label htmlFor={id} className="cursor-pointer select-none text-xs text-ink-muted">
        <span className="text-ink">{label}</span>{description && <span className="block text-2xs text-ink-faint">{description}</span>}
      </label>
    </div>
  );
}

// ------------------------------------------------------------------ Progress
export function ProgressBar({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div>
      <div className="mb-1 flex justify-between text-2xs text-ink-muted"><span>{label}</span><span className="num">{pct.toFixed(0)}%</span></div>
      <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}
        className="h-1.5 w-full overflow-hidden rounded-full bg-surface-3">
        <div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/** Error relative to the alarm threshold on one horizontal scale (threshold marked in amber). */
export function ThresholdBar({ error, threshold, compact }: { error: number; threshold: number; compact?: boolean }) {
  const ratio = threshold > 0 ? error / threshold : 0;
  // Scale to 2 × threshold so the threshold sits in the middle; larger errors fill the bar.
  const pct = Math.min(100, ratio * 50);
  const over = error > threshold;
  return (
    <span className={clsx("relative block h-1.5 rounded-full bg-surface-3", compact ? "w-16" : "w-full")} aria-hidden>
      <span className={clsx("absolute inset-y-0 left-0 rounded-full", over ? "bg-danger" : "bg-ok/80")} style={{ width: `${pct}%` }} />
      <span className="absolute -inset-y-0.5 left-1/2 w-px bg-warn" />
    </span>
  );
}
