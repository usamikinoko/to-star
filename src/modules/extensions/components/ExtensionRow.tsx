import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { PencilIcon, TrashIcon } from "@/shared/ui/icons/ActionIcons";
import type { ExtensionItem, ExtensionKind } from "../types/extension.types";

type ExtensionRowProps = {
  kind: ExtensionKind;
  item: ExtensionItem;
  divided: boolean;
  onOpenDetail: (event: MouseEvent) => void;
  onEdit: () => void;
  onDelete: () => void;
};

export const ExtensionRow = (props: ExtensionRowProps) => {
  return (
    <div
      class={cn(
        "flex min-h-12 items-center gap-2 px-3.5 py-2",
        props.divided && "border-t border-border",
      )}
    >
      <button
        type="button"
        class="flex min-w-0 flex-1 items-center rounded-[4px] py-0.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        onClick={(event) => props.onOpenDetail(event)}
      >
        <span class="min-w-0 truncate text-sm font-medium text-foreground">{props.item.name}</span>
      </button>
      <Button
        variant="ghost"
        size="sm"
        onClick={props.onEdit}
        class="h-7 shrink-0 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
      >
        <PencilIcon class="h-3 w-3" />
        编辑
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={props.onDelete}
        class="h-7 shrink-0 gap-1 px-2 text-xs text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
      >
        <TrashIcon class="h-3 w-3" />
        删除
      </Button>
    </div>
  );
};
