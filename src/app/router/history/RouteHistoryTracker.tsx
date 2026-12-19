import { useLocation } from "@solidjs/router";
import { createEffect, on } from "solid-js";
import { tabStore } from "@/modules/tabs/state/tabStore";

export const RouteHistoryTracker = () => {
  const location = useLocation();

  createEffect(
    on(
      () => location.pathname,
      (path) => {
        if (path !== "/") {
          tabStore.recordVisit(path);
        }
      },
      { defer: false },
    ),
  );

  return null;
};
