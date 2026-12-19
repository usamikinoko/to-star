import { createEffect, createSignal, For, onCleanup } from "solid-js";
import { Portal } from "solid-js/web";
import { cn } from "@/shared/lib/utils";

export type ContextMenuItem = {
  label: string;
  disabled?: boolean;
  danger?: boolean;
  onSelect: () => void;
};

type ContextMenuProps = {
  x: number;
  y: number;
  items: ContextMenuItem[];
  onClose: () => void;
};

export const ContextMenu = (props: ContextMenuProps) => {
  let menu: HTMLDivElement | undefined;
  const [position, setPosition] = createSignal({ left: props.x, top: props.y });

  createEffect(() => {
    const x = props.x;
    const y = props.y;
    const rect = menu?.getBoundingClientRect();
    const width = rect?.width ?? 144;
    const height = rect?.height ?? 64;
    setPosition({
      left: Math.min(Math.max(x, 8), window.innerWidth - width - 8),
      top: Math.min(Math.max(y, 8), window.innerHeight - height - 8),
    });
  });

  createEffect(() => {
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent) {
        if (event.key === "Escape") {
          props.onClose();
        }

        return;
      }

      if (event.type === "pointerdown" && menu?.contains(event.target as Node)) {
        return;
      }

      props.onClose();
    };

    window.addEventListener("pointerdown", close, true);
    window.addEventListener("contextmenu", close, true);
    window.addEventListener("keydown", close, true);
    window.addEventListener("resize", props.onClose);
    window.addEventListener("scroll", props.onClose, true);

    onCleanup(() => {
      window.removeEventListener("pointerdown", close, true);
      window.removeEventListener("contextmenu", close, true);
      window.removeEventListener("keydown", close, true);
      window.removeEventListener("resize", props.onClose);
      window.removeEventListener("scroll", props.onClose, true);
    });
  });

  return (
    <Portal>
      <div
        ref={menu}
        class="fixed z-[80] min-w-[136px] rounded-[4px] border border-border bg-popover p-1 text-popover-foreground shadow-floating"
        style={{ left: `${position().left}px`, top: `${position().top}px` }}
        onContextMenu={(event) => event.preventDefault()}
      >
        <For each={props.items}>
          {(item) => (
            <button
              type="button"
              disabled={item.disabled}
              class={cn(
                "flex h-7 w-full items-center justify-start rounded-[4px] px-2 text-left text-[13px] outline-none transition-colors focus-visible:bg-accent disabled:pointer-events-none disabled:opacity-40",
                item.danger
                  ? "text-destructive hover:bg-destructive/10"
                  : "text-foreground hover:bg-accent",
              )}
              onClick={() => {
                if (item.disabled) {
                  return;
                }

                item.onSelect();
                props.onClose();
              }}
            >
              {item.label}
            </button>
          )}
        </For>
      </div>
    </Portal>
  );
};
