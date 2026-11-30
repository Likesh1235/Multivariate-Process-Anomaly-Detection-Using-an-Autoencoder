import type { ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { routeFor } from "../../routes";
import { PageHeader } from "../ui/primitives";

/** Page header filled from the route table, so titles and descriptions are defined once (src/routes.ts). */
export function RouteHeader({ actions, meta, description }: { actions?: ReactNode; meta?: ReactNode; description?: ReactNode }) {
  const route = routeFor(useLocation().pathname);
  return <PageHeader title={route?.title ?? "Page not found"} description={description ?? route?.description} actions={actions} meta={meta} />;
}
