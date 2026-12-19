import { onCleanup, onMount, type ParentProps } from "solid-js";
import { RouteHistoryTracker } from "@/app/router/history/RouteHistoryTracker";
import { agentStore } from "@/modules/agent/state/agentStore";
import { HotkeysProvider } from "@/modules/hotkeys/state/HotkeysProvider";
import { MessageViewport } from "@/modules/message/components/MessageViewport";
import { tabStore } from "@/modules/tabs/state/tabStore";
import { ConfirmDialog } from "@/shared/ui/confirm";
import { TabRouteSync } from "@/modules/tabs/components/TabRouteSync";
import { TitleBar } from "./titlebar/TitleBar";

export const WorkbenchLayout = (props: ParentProps) => {
  onMount(() => {
    void agentStore.refreshSessions();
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
        <ConfirmDialog />
        <MessageViewport />
      </div>
    </HotkeysProvider>
  );
};
