import clsx from "clsx";
import { PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { NavLink } from "react-router-dom";
import { ROUTES, ROUTE_GROUPS } from "../../routes";
import { APP_VERSION } from "../../lib/config";
import { fmtNum } from "../../lib/format";
import { useStatusPills } from "./StatusPills";
import { StatusDot, Tooltip } from "../ui/primitives";
import { Wordmark } from "./Logo";

function NavItems({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  return (
    <div className="space-y-5">
      {ROUTE_GROUPS.map((group) => (
        <div key={group}>
          {collapsed ? <div className="mx-2.5 mb-2 border-t border-line" aria-hidden /> : (
            <p className="overline mb-1.5 px-2.5">{group}</p>
          )}
          <ul className="space-y-0.5">
            {ROUTES.filter((r) => r.group === group).map(({ path, label, icon: Icon }) => {
              const link = (
                <NavLink to={path} end={path === "/"} onClick={onNavigate}
                  className={({ isActive }) => clsx(
                    "relative flex h-8 w-full items-center gap-2.5 rounded-control px-2.5 text-[0.8125rem] transition-colors duration-150",
                    collapsed && "justify-center px-0",
                    isActive ? "bg-surface-3 font-medium text-ink" : "text-ink-muted hover:bg-surface-3/60 hover:text-ink",
                  )}>
                  {({ isActive }) => (
                    <>
                      <span className={clsx("absolute inset-y-1.5 left-0 w-[3px] rounded-r-full bg-accent transition-opacity", isActive ? "opacity-100" : "opacity-0")} aria-hidden />
                      <Icon className={clsx("h-4 w-4 shrink-0", isActive ? "text-accent" : "text-ink-faint")} aria-hidden />
                      {collapsed ? <span className="sr-only">{label}</span> : <span className="truncate">{label}</span>}
                    </>
                  )}
                </NavLink>
              );
              return <li key={path}>{collapsed ? <Tooltip label={label} side="right" className="flex w-full">{link}</Tooltip> : link}</li>;
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** Compact system status from real API answers (nothing shows as ready until /health and /model/status answer). */
function StatusFooter({ collapsed }: { collapsed: boolean }) {
  const pills = useStatusPills();
  const api = pills.find((p) => p.key === "api")!;
  const model = pills.find((p) => p.key === "model")!;
  if (collapsed) {
    return (
      <div className="flex flex-col items-center gap-2 py-3" role="group" aria-label="System status">
        <Tooltip label={`API: ${api.value}`} side="right"><span className="flex h-5 w-5 items-center justify-center" aria-label={`API ${api.value}`}><StatusDot tone={api.tone} /></span></Tooltip>
        <Tooltip label={`Model: ${model.value}`} side="right"><span className="flex h-5 w-5 items-center justify-center" aria-label={`Model ${model.value}`}><StatusDot tone={model.tone} /></span></Tooltip>
      </div>
    );
  }
  return (
    <div className="mx-3 mb-3 rounded-control border border-line bg-surface-2/60 px-3 py-2.5" role="group" aria-label="System status">
      <dl className="space-y-1.5 text-xs">
        {[api, model].map((p) => (
          <div key={p.key} className="flex items-center justify-between gap-2" title={p.title}>
            <dt className="flex items-center gap-2 text-ink-faint"><StatusDot tone={p.tone} />{p.label}</dt>
            <dd className="truncate font-medium text-ink">{p.value}</dd>
          </div>
        ))}
        {model.extra && (
          <div className="flex items-center justify-between gap-2 border-t border-line pt-1.5">
            <dt className="text-ink-faint">Threshold</dt>
            <dd className="tabular text-ink-muted">{fmtNum(model.extra.threshold)}</dd>
          </div>
        )}
        {model.extra?.modelId && (
          <div className="flex items-center justify-between gap-2">
            <dt className="text-ink-faint">Model ID</dt>
            <dd className="truncate font-mono text-2xs text-ink-muted">{model.extra.modelId}</dd>
          </div>
        )}
      </dl>
    </div>
  );
}

/** Desktop navigation (collapsible to an icon rail with tooltips). */
export function Sidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  return (
    <aside aria-label="Primary" className={clsx(
      "sticky top-0 hidden h-screen shrink-0 flex-col border-r border-line bg-surface-1 transition-[width] duration-200 lg:flex",
      collapsed ? "w-[60px]" : "w-[240px]",
    )}>
      <div className={clsx("flex h-14 shrink-0 items-center", collapsed ? "justify-center" : "px-4")}>
        <Wordmark collapsed={collapsed} />
      </div>
      <nav id="primary-nav" aria-label="Main navigation" className={clsx("flex-1 overflow-y-auto py-4", collapsed ? "px-2" : "px-3")}>
        <NavItems collapsed={collapsed} />
      </nav>
      <StatusFooter collapsed={collapsed} />
      <div className={clsx("flex h-11 items-center border-t border-line px-2", collapsed ? "justify-center" : "justify-between")}>
        {!collapsed && <span className="pl-2 text-2xs text-ink-faint">Dashboard v{APP_VERSION}</span>}
        <Tooltip label={collapsed ? "Expand" : "Collapse"} side={collapsed ? "right" : "top"}>
          <button type="button" className="btn-icon h-7 w-7" onClick={onToggle} aria-controls="primary-nav" aria-expanded={!collapsed}
            aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}>
            {collapsed ? <PanelLeftOpen className="h-4 w-4" aria-hidden /> : <PanelLeftClose className="h-4 w-4" aria-hidden />}
          </button>
        </Tooltip>
      </div>
    </aside>
  );
}

/** Mobile drawer navigation (modal dialog; Escape closes; focus returns to the trigger). */
export function MobileNav({ open, onClose }: { open: boolean; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = overflow; previous?.focus?.(); };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 lg:hidden">
      <div className="absolute inset-0 bg-canvas/80 backdrop-blur-[2px]" onClick={onClose} aria-hidden />
      <div role="dialog" aria-modal="true" aria-label="Navigation" className="absolute inset-y-0 left-0 flex w-[280px] max-w-[85vw] flex-col border-r border-line bg-surface-1 shadow-pop">
        <div className="flex h-14 items-center justify-between px-4">
          <Wordmark />
          <button ref={closeRef} type="button" className="btn-icon" onClick={onClose} aria-label="Close navigation"><X className="h-4 w-4" aria-hidden /></button>
        </div>
        <nav aria-label="Main navigation" className="flex-1 overflow-y-auto px-3 py-4"><NavItems collapsed={false} onNavigate={onClose} /></nav>
        <StatusFooter collapsed={false} />
      </div>
    </div>
  );
}
