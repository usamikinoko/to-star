import { createEffect, on, onCleanup, onMount } from "solid-js";
import { tabStore } from "../state/tabStore";

export const useTabViewport = () => {
  let element: HTMLElement | undefined;
  let appliedKey = "";
  let retryTimer: number | undefined;

  const clearRetry = () => {
    if (retryTimer !== undefined) {
      window.clearTimeout(retryTimer);
      retryTimer = undefined;
    }
  };

  const applyScroll = (top: number, attempt = 0) => {
    if (!element) {
      return;
    }

    element.scrollTop = top;

    if (Math.abs(element.scrollTop - top) > 1 && attempt < 20) {
      retryTimer = window.setTimeout(() => applyScroll(top, attempt + 1), 60);
    } else {
      retryTimer = undefined;
    }
  };

  const apply = () => {
    const tab = tabStore.activeTab();

    if (!element || !tab) {
      return;
    }

    const key = `${tab.id}:${tab.path}`;

    if (appliedKey === key) {
      return;
    }

    appliedKey = key;
    clearRetry();
    applyScroll(tabStore.savedViewport(tab.id) ?? 0);
  };

  createEffect(
    on(
      () => {
        const tab = tabStore.activeTab();
        return `${tabStore.activeTabId()}:${tab?.path ?? ""}`;
      },
      () => queueMicrotask(apply),
    ),
  );

  onMount(apply);
  onCleanup(clearRetry);

  const ref = (el: HTMLElement) => {
    element = el;
    queueMicrotask(apply);
  };

  const onScroll = () => {
    if (element) {
      tabStore.recordViewport(element.scrollTop);
    }
  };

  const reset = () => {
    if (!element) {
      return;
    }

    clearRetry();
    element.scrollTop = 0;
    tabStore.recordViewport(0);
  };

  return { ref, onScroll, reset };
};
