import { useMemo } from "react";
import { useTheme } from "../state/ThemeContext";

/** Resolve theme tokens to concrete colors for SVG charts (falls back to dark-theme values). */
const FALLBACK: Record<string, string> = {
  accent: "54 214 208", teal: "45 190 170", warn: "242 179 61", danger: "244 112 103", ok: "52 199 140",
  info: "120 160 230", "ink-muted": "148 163 184", "ink-faint": "125 139 160", line: "38 50 65", "surface-2": "18 25 34",
};

function read(name: string): string {
  const v = typeof window !== "undefined" ? getComputedStyle(document.documentElement).getPropertyValue(`--c-${name}`).trim() : "";
  return `rgb(${v || FALLBACK[name]})`;
}

export interface ChartColors {
  accent: string; teal: string; warn: string; danger: string; ok: string; info: string;
  muted: string; faint: string; grid: string; surface: string; series: string[];
}

export function useChartColors(): ChartColors {
  const { theme } = useTheme();
  return useMemo(() => {
    const c = {
      accent: read("accent"), teal: read("teal"), warn: read("warn"), danger: read("danger"), ok: read("ok"),
      info: read("info"), muted: read("ink-muted"), faint: read("ink-faint"), grid: read("line"), surface: read("surface-2"),
    };
    // Series palette avoids amber/red/green, which are reserved for alarm limit, anomaly and normal state.
    const series = [c.accent, c.info, "rgb(176 150 210)", "rgb(150 160 172)", "rgb(222 140 190)", c.teal];
    return { ...c, series };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme]);
}
