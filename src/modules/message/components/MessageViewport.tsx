import { For } from "solid-js";
import { Portal } from "solid-js/web";
import { cn } from "@/shared/lib/utils";
import { CloseIcon } from "@/shared/ui/icons/AppIcons";
import { dismissMessage, messageList } from "../state/messageStore";
import type { MessageLevel } from "../types/message.types";
import { MessageLevelIcon } from "./MessageLevelIcon";

const levelTone: Record<MessageLevel, string> = {
  debug: "text-muted-foreground",
  info: "text-foreground",
  warn: "text-amber-600",
  error: "text-destructive",
};

export const MessageViewport = () => (
  <Portal>
    <div
      class="pointer-events-none fixed bottom-4 right-4 z-[70] flex w-[320px] max-w-[calc(100vw-32px)] flex-col items-stretch gap-2"
      aria-live="polite"
    >
      <For each={messageList()}>
        {(item) => (
          <div
            class={cn(
              "message-enter group pointer-events-auto relative flex items-start gap-2 rounded-[4px] border border-border bg-card px-3 py-2.5 text-sm shadow-floating transition-all duration-200",
              item.leaving && "translate-x-2 opacity-0",
            )}
          >
            <span class={cn("mt-0.5 shrink-0", levelTone[item.level])}>
              <MessageLevelIcon level={item.level} class="h-4 w-4" />
            </span>
            <p class="min-w-0 flex-1 whitespace-pre-wrap break-words pr-5 text-[13px] leading-5 text-foreground">
              {item.text}
            </p>
            <button
              type="button"
              aria-label="关闭消息"
              class="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-[3px] border-0 bg-transparent p-0 text-muted-foreground opacity-0 outline-none transition-opacity hover:bg-accent hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring/40 group-hover:opacity-100"
              onClick={() => dismissMessage(item.id)}
            >
              <CloseIcon class="h-3 w-3" />
            </button>
          </div>
        )}
      </For>
    </div>
  </Portal>
);
