import { Activity, BookOpenCheck, FlaskConical, History, LayoutDashboard, Radar, Settings2, Workflow, type LucideIcon } from "lucide-react";

export type RouteGroup = "Monitoring" | "Analytics" | "System";
export interface RouteMeta {
  path: string;
  /** Navigation label (also the last breadcrumb). */
  label: string;
  /** Page heading (<h1> in the page header). */
  title: string;
  /** One-line purpose shown under the page heading and as the navigation tooltip. */
  description: string;
  icon: LucideIcon;
  group: RouteGroup;
}

export const ROUTES: RouteMeta[] = [
  { path: "/", label: "Overview", title: "Production Overview", description: "Monitor process behavior, detect anomalies, and investigate sensor deviations.", icon: LayoutDashboard, group: "Monitoring" },
  { path: "/monitor", label: "Live Monitor", title: "Live Monitor", description: "Replay a held-out CSV through the model in batches and watch each score arrive. A user-started replay, not a live plant connection.", icon: Activity, group: "Monitoring" },
  { path: "/predictions", label: "Predictions", title: "Predictions", description: "Validate sensor samples, score them with the API and inspect every result.", icon: Workflow, group: "Monitoring" },
  { path: "/research", label: "Research Results", title: "Research Results", description: "Research question, method and saved results of the synthetic-anomaly experiment.", icon: BookOpenCheck, group: "Analytics" },
  { path: "/sensors", label: "Sensor Explorer", title: "Sensor Explorer", description: "Measurements and reconstruction error side by side for samples scored in this session.", icon: Radar, group: "Analytics" },
  { path: "/history", label: "History", title: "Prediction History", description: "Every prediction the API has stored, newest first.", icon: History, group: "Analytics" },
  { path: "/evaluation", label: "Evaluation", title: "Model Evaluation", description: "Saved evaluation report on synthetic anomalies: operating point, detector comparison and uncertainty.", icon: FlaskConical, group: "Analytics" },
  { path: "/settings", label: "Settings", title: "Settings", description: "Display preferences, read-only API configuration and model metadata.", icon: Settings2, group: "System" },
];

export function routeFor(pathname: string): RouteMeta | undefined {
  return ROUTES.find((r) => (r.path === "/" ? pathname === "/" : pathname.startsWith(r.path)));
}

export const ROUTE_GROUPS: RouteGroup[] = ["Monitoring", "Analytics", "System"];
