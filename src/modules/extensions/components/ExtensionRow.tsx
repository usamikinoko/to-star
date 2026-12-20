import { Show } from "solid-js";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { PencilIcon, TrashIcon } from "@/shared/ui/icons/ActionIcons";
import type { ExtensionItem } from "../types/extension.types";

type ExtensionRowProps = {
  item: ExtensionItem;
  divided: boolean;
  onOpenDetail: (el: HTMLElement) => void;
  onEdit?: () => void;
  onDelete?: () => void;
};

export const ExtensionRow = (props: ExtensionRowProps) => {
  let row: HTMLDivElement | undefined;

  return (
    <div
      ref={row}
      class={cn(
        "flex min-h-12 items-center gap-3 px-4 py-3",
        props.divided && "border-t border-border",
      )}
    >
      <button
        type="button"
        class="flex min-w-0 flex-1 items-center rounded-[4px] py-0.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        onClick={() => {
          if (row) {
            props.onOpenDetail(row);
          }
        }}
      >
        <span class="flex min-w-0 items-baseline gap-2">
          <span class="min-w-0 truncate text-[13px] font-medium leading-5 text-foreground">
            {props.item.name}
          </span>
          <span class="min-w-0 truncate text-[13px] leading-5 text-muted-foreground">
            {props.item.id}
          </span>
        </span>
      </button>
      <Show when={props.onEdit}>
        <Button
          variant="ghost"
          size="sm"
          onClick={props.onEdit}
          class="h-8 shrink-0 gap-2 px-3 text-[13px] text-muted-foreground hover:text-foreground"
        >
          <PencilIcon class="h-3.5 w-3.5" />
          编辑
        </Button>
      </Show>
      <Show when={props.onDelete}>
        <Button
          variant="ghost"
          size="sm"
          onClick={props.onDelete}
          class="h-8 shrink-0 gap-2 px-3 text-[13px] text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
        >
          <TrashIcon class="h-3.5 w-3.5" />
          删除
        </Button>
      </Show>
    </div>
  );
};
