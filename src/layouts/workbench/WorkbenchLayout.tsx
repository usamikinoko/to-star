import { createEffect, onCleanup, onMount, Show, type ParentProps } from "solid-js";
import { RouteHistoryTracker } from "@/app/router/history/RouteHistoryTracker";
import { agentStore } from "@/modules/agent/state/agentStore";
import { GlobalSearchDialog } from "@/modules/global-search/components/GlobalSearchDialog";
import { globalSearchOpen } from "@/modules/global-search/state/globalSearchStore";
import { HotkeysProvider } from "@/modules/hotkeys/state/HotkeysProvider";
import { logWarn } from "@/modules/logging/services/logger";
import { MessageViewport } from "@/modules/message/components/MessageViewport";
import {
  appearanceConfig,
  applyTheme,
  loadPreferencesStore,
} from "@/modules/preferences/state/preferencesStore";
import { tabStore } from "@/modules/tabs/state/tabStore";
import { ConfirmDialog } from "@/shared/ui/confirm";
import { getErrorMessage } from "@/shared/lib/backend";
import { TabRouteSync } from "@/modules/tabs/components/TabRouteSync";
import { TitleBar } from "./titlebar/TitleBar";

export const WorkbenchLayout = (props: ParentProps) => {
  createEffect(() => {
    applyTheme(appearanceConfig().theme);
  });

  onMount(() => {
    void agentStore.refreshSessions();
    void loadPreferencesStore().catch((error) => {
      logWarn("preferences", `读取偏好配置失败：${getErrorMessage(error)}`);
    });

    const media = window.matchMedia?.("(prefers-color-scheme: dark)");
    const onSchemeChange = () => {
      if (appearanceConfig().theme === "system") {
        applyTheme("system");
      }
    };
    media?.addEventListener("change", onSchemeChange);

    const flush = () => tabStore.flushPersist();
    const onVisibility = () => {
      if (document.hidden) {
        flush();
      }
    };

    window.addEventListener("pagehide", flush);
    window.addEventListener("beforeunload", flush);
    document.addEventListener("visibilitychange", onVisibility);
    onCleanup(() => {
      media?.removeEventListener("change", onSchemeChange);
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("beforeunload", flush);
      document.removeEventListener("visibilitychange", onVisibility);
    });
  });

  return (
    <HotkeysProvider>
      <div class="flex h-full w-full flex-col gap-1 overflow-hidden bg-background p-2 text-foreground">
        <RouteHistoryTracker />
        <TabRouteSync />
        <TitleBar />
        <main class="min-h-0 flex-1 overflow-hidden rounded-[4px] bg-card text-card-foreground shadow-soft">
          {props.children}
        </main>
        <Show when={globalSearchOpen()}>
          <GlobalSearchDialog />
        </Show>
        <ConfirmDialog />
        <MessageViewport />
      </div>
    </HotkeysProvider>
  );
};
