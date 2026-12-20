import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { PencilIcon } from "@/shared/ui/icons/ActionIcons";
import type { ProviderConfig } from "../types/provider.types";

type ProviderListItemProps = {
  provider: ProviderConfig;
  divided: boolean;
  onEdit: () => void;
};

export const ProviderListItem = (props: ProviderListItemProps) => (
  <div
    class={cn(
      "flex min-h-12 items-center justify-between gap-4 px-4 py-3",
      props.divided && "border-t border-border",
    )}
  >
    <span class="min-w-0 truncate text-[13px] font-medium leading-5 text-foreground">
      {props.provider.name}
    </span>
    <Button
      variant="ghost"
      size="sm"
      onClick={props.onEdit}
      class="h-8 shrink-0 gap-2 px-3 text-[13px] text-muted-foreground hover:text-foreground"
    >
      <PencilIcon class="h-3.5 w-3.5" />
      编辑
    </Button>
  </div>
);
