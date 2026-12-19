import { createEffect, on } from "solid-js";
import { useLocation } from "@solidjs/router";
import { tabStore } from "../state/tabStore";

export const TabRouteSync = () => {
  const location = useLocation();

  createEffect(
    on(
      () => location.pathname,
      (path) => {
        if (path === "/") {
          return;
        }

        tabStore.syncPath(path);
      },
      { defer: false },
    ),
  );

  return null;
};
