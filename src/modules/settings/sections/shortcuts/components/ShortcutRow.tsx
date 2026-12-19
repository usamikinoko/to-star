import { For, Show } from "solid-js";
import { cn } from "@/shared/lib/utils";
import type { HotkeyDefinition } from "@/modules/hotkeys/types/hotkeys.types";
import { formatHotkeyKeys } from "@/modules/hotkeys/utils/hotkeyFormatter";
import { RotateCcwIcon } from "@/shared/ui/icons/ActionIcons";
import { ShortcutKeycap } from "./ShortcutKeycap";
import { ShortcutRecorder } from "./ShortcutRecorder";

type ShortcutRowProps = {
  item: HotkeyDefinition;
  combo: string;
  modified: boolean;
  divided: boolean;
  recording: boolean;
  error?: string;
  onStartRecord: () => void;
  onCancelRecord: () => void;
  onCapture: (combo: string) => void;
  onReset: () => void;
};

export const ShortcutRow = (props: ShortcutRowProps) => (
  <div class={cn(props.divided && "border-t border-border")}>
    <div class="flex min-h-12 items-center justify-between gap-4 px-3.5 py-2">
      <span class="truncate text-sm text-foreground">{props.item.label}</span>
      <div class="flex shrink-0 items-center gap-1.5">
        <Show when={props.modified && !props.recording}>
          <button
            type="button"
            aria-label="恢复默认快捷键"
            onClick={props.onReset}
            class="flex h-7 w-7 items-center justify-center rounded-[4px] text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/30"
          >
            <RotateCcwIcon class="h-3.5 w-3.5" />
          </button>
        </Show>
        <Show
          when={props.recording}
          fallback={
            <button
              type="button"
              onClick={props.onStartRecord}
              class="flex h-7 items-center gap-1 rounded-[4px] px-1.5 outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/30"
            >
              <For each={formatHotkeyKeys(props.combo)}>
                {(key) => <ShortcutKeycap label={key} />}
              </For>
            </button>
          }
        >
          <ShortcutRecorder onCancel={props.onCancelRecord} onCapture={props.onCapture} />
        </Show>
      </div>
    </div>
    <Show when={props.error}>
      <p class="px-3.5 pb-2 text-sm text-destructive">{props.error}</p>
    </Show>
  </div>
);
