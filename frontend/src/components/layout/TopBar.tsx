import { ChevronRight, Menu, Moon, RefreshCw, Sun } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import clsx from "clsx";
import { routeFor } from "../../routes";
import { useStatus } from "../../state/StatusContext";
import { useTheme } from "../../state/ThemeContext";
import { StatusPills, useStatusPills } from "./StatusPills";
import { StatusDot, Tooltip } from "../ui/primitives";

/** Application header: page context (breadcrumb), live status indicators, refresh and theme. */
export function TopBar({ onOpenMobileNav }: { onOpenMobileNav: () => void }) {
  const { pathname } = useLocation();
  const meta = routeFor(pathname);
  const { refresh, refreshing } = useStatus();
  const { theme, toggle } = useTheme();
  const pills = useStatusPills();
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-canvas/85 backdrop-blur-md supports-[backdrop-filter]:bg-canvas/70">
      <div className="mx-auto flex h-14 w-full max-w-[1600px] items-center gap-3 px-4 sm:px-6 lg:px-8">
        <button type="button" className="btn-icon -ml-1 lg:hidden" onClick={onOpenMobileNav} aria-label="Open navigation">
          <Menu className="h-5 w-5" aria-hidden />
        </button>
        <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
          <ol className="flex min-w-0 items-center gap-1.5 text-[0.8125rem]">
            <li className="hidden sm:block"><Link to="/" className="text-ink-faint transition-colors hover:text-ink">Production Pulse</Link></li>
            <li className="hidden text-line-strong sm:block" aria-hidden><ChevronRight className="h-3.5 w-3.5" /></li>
            <li className="hidden text-ink-faint md:block">{meta?.group ?? "—"}</li>
            <li className="hidden text-line-strong md:block" aria-hidden><ChevronRight className="h-3.5 w-3.5" /></li>
            <li className="truncate font-medium text-ink" aria-current="page">{meta?.label ?? "Not found"}</li>
          </ol>
        </nav>
        <StatusPills className="hidden xl:flex" />
        {/* Compact form of the same indicators below xl: dots with visible short labels for screen readers. */}
        <ul aria-label="System status (compact)" className="flex items-center gap-2 xl:hidden">
          {pills.filter((p) => p.key !== "db").map((p) => (
            <li key={p.key}>
              <Tooltip align="end" label={`${p.label}: ${p.value}`}>
                <span tabIndex={0} role="img" aria-label={`${p.label}: ${p.value}`} className="flex h-7 items-center gap-1.5 rounded-full border border-line bg-surface-2 px-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-accent/40">
                  <StatusDot tone={p.tone} /><span className="text-ink-muted" aria-hidden>{p.label}</span>
                </span>
              </Tooltip>
            </li>
          ))}
        </ul>
        <div className="flex items-center gap-0.5 border-l border-line pl-2">
          <Tooltip align="end" label="Refresh status">
            <button type="button" className="btn-icon" onClick={() => void refresh()} aria-label="Refresh status" disabled={refreshing}>
              <RefreshCw className={clsx("h-4 w-4", refreshing && "animate-spin")} aria-hidden />
            </button>
          </Tooltip>
          <Tooltip align="end" label={theme === "dark" ? "Light theme" : "Dark theme"}>
            <button type="button" className="btn-icon" onClick={toggle} aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}>
              {theme === "dark" ? <Sun className="h-4 w-4" aria-hidden /> : <Moon className="h-4 w-4" aria-hidden />}
            </button>
          </Tooltip>
        </div>
      </div>
    </header>
  );
}
