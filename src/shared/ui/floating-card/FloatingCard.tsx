import { createMemo, createEffect, onCleanup, type ParentProps } from "solid-js";
import { Portal } from "solid-js/web";
import { cn } from "@/shared/lib/utils";

export type FloatingAnchor = {
  rect: DOMRect;
  el: HTMLElement;
};

type FloatingCardProps = ParentProps<{
  anchor: FloatingAnchor;
  width?: number;
  placement?: "auto" | "bottom";
  matchAnchorWidth?: boolean;
  maxHeight?: number;
  onClose: () => void;
  class?: string;
}>;

export const FloatingCard = (props: FloatingCardProps) => {
  let panelRef: HTMLDivElement | undefined;
  const width = createMemo(() => {
    const desired = props.matchAnchorWidth
      ? props.anchor.rect.width
      : (props.width ?? 248);
    return Math.min(Math.max(desired, 120), window.innerWidth - 16);
  });
  const position = createMemo(() => {
    const rect = props.anchor.rect;
    const left = Math.min(
      Math.max(8, rect.left),
      Math.max(8, window.innerWidth - width() - 8),
    );
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const below =
      props.placement === "bottom" || spaceBelow >= 180 || spaceBelow >= spaceAbove;
    const available = Math.max(120, below ? spaceBelow : spaceAbove);
    const maxHeight = Math.min(props.maxHeight ?? available, available);

    return {
      left: `${left}px`,
      top: below ? `${rect.bottom + 6}px` : "auto",
      bottom: below ? "auto" : `${window.innerHeight - rect.top + 6}px`,
      width: `${width()}px`,
      "max-height": `${maxHeight}px`,
    };
  });

  createEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;

      if (!target) {
        return;
      }

      if (panelRef?.contains(target) || props.anchor.el.contains(target)) {
        return;
      }

      props.onClose();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        props.onClose();
      }
    };

    const handleResize = () => props.onClose();
    document.addEventListener("pointerdown", handlePointerDown, true);
    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("resize", handleResize);

    onCleanup(() => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("resize", handleResize);
    });
  });

  return (
    <Portal>
      <div
        ref={panelRef}
        role="dialog"
        style={position()}
        class={cn(
          "fixed z-[60] overflow-y-auto rounded-[4px] border border-border bg-popover text-popover-foreground shadow-floating",
          props.class,
        )}
      >
        {props.children}
      </div>
    </Portal>
  );
};
