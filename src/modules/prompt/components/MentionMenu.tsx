import { createEffect, Show } from "solid-js";
import { Dynamic } from "solid-js/web";
import { cn } from "@/shared/lib/utils";
import { EXTENSION_META } from "@/modules/extensions/config/extensionKinds";
import type { MentionOption } from "../mentions/mentionTypes";

type MentionMenuProps = {
  options: MentionOption[];
  active: number;
  onActive: (index: number) => void;
  onSelect: (option: MentionOption) => void;
};

export const MentionMenu = (props: MentionMenuProps) => {
  let list: HTMLDivElement | undefined;

  createEffect(() => {
    const index = props.active;
    props.options;
    const item = list?.querySelector<HTMLElement>(`[data-index="${index}"]`);
    item?.scrollIntoView({ block: "nearest" });
  });

  return (
    <div class="absolute bottom-[calc(100%+6px)] left-2 right-2 z-40 overflow-hidden rounded-[4px] border border-border bg-popover text-popover-foreground shadow-floating">
      <div
        ref={list}
        role="listbox"
        class="max-h-60 overflow-y-auto overscroll-contain p-1"
        onWheel={(event) => event.stopPropagation()}
      >
        <Show
          when={props.options.length > 0}
          fallback={
            <div class="flex h-12 items-center justify-center text-sm text-muted-foreground">
              无匹配项
            </div>
          }
        >
          {props.options.map((option, index) => (
            <button
              type="button"
              role="option"
              data-index={index}
              aria-selected={props.active === index}
              class={cn(
                "flex h-9 w-full items-center gap-2 rounded-[4px] px-2.5 text-left text-sm outline-none transition-colors",
                props.active === index
                  ? "bg-accent text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
              onMouseEnter={() => props.onActive(index)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => props.onSelect(option)}
            >
              <Dynamic
                component={EXTENSION_META[option.kind].icon}
                class="h-4 w-4 shrink-0"
              />
              <span class="min-w-0 flex-1 truncate text-foreground/90">{option.name}</span>
            </button>
          ))}
        </Show>
      </div>
    </div>
  );
};
