import { Dynamic } from "solid-js/web";
import { cn } from "@/shared/lib/utils";
import type { SettingsNavItem as SettingsNavItemType } from "../types/settings.types";

type SettingsNavItemProps = {
  item: SettingsNavItemType;
  active: boolean;
  onSelect: (id: SettingsNavItemType["id"]) => void;
};

export const SettingsNavItem = (props: SettingsNavItemProps) => (
  <button
    type="button"
    onClick={() => props.onSelect(props.item.id)}
    aria-current={props.active ? "page" : undefined}
    class={cn(
      "flex h-9 w-full items-center gap-2 rounded-[4px] border-0 px-3 text-left text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/30",
      props.active
        ? "bg-accent text-foreground"
        : "bg-transparent text-muted-foreground hover:bg-accent/60 hover:text-foreground",
    )}
  >
    <Dynamic component={props.item.icon} class="h-4 w-4 shrink-0" />
    <span class="truncate">{props.item.label}</span>
  </button>
);
