import { useLocation } from "@solidjs/router";
import { createEffect } from "solid-js";
import { recordRouteVisit } from "./routeHistory";

export const RouteHistoryTracker = () => {
  const location = useLocation();

  createEffect(() => {
    recordRouteVisit(location.pathname);
  });

  return null;
};
