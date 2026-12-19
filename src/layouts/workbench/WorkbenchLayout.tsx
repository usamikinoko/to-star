import type { ParentProps } from "solid-js";
import { RouteHistoryTracker } from "@/app/router/history/RouteHistoryTracker";
import { HotkeysProvider } from "@/modules/hotkeys/state/HotkeysProvider";
import { MessageViewport } from "@/modules/message/components/MessageViewport";
import { ConfirmDialog } from "@/shared/ui/confirm";
import { TitleBar } from "./titlebar/TitleBar";

export const WorkbenchLayout = (props: ParentProps) => (
  <HotkeysProvider>
    <div class="flex h-full w-full flex-col gap-1 overflow-hidden bg-background p-2 text-foreground">
      <RouteHistoryTracker />
      <TitleBar />
      <main class="min-h-0 flex-1 overflow-hidden rounded-[4px] bg-card text-card-foreground shadow-soft">
        {props.children}
      </main>
      <ConfirmDialog />
      <MessageViewport />
    </div>
  </HotkeysProvider>
);
