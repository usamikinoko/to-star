import { DropdownMenu as KobalteDropdownMenu } from "@kobalte/core/dropdown-menu";
import { splitProps, type ComponentProps } from "solid-js";
import { cn } from "@/shared/lib/utils";
import { ChevronRightIcon } from "@/shared/ui/icons/AppIcons";
import { dropdownSubTriggerStyles } from "../styles/dropdownMenuStyles";

export const DropdownMenuSub = KobalteDropdownMenu.Sub;

export const DropdownMenuSubTrigger = (
  props: ComponentProps<typeof KobalteDropdownMenu.SubTrigger>,
) => {
  const [local, others] = splitProps(props, ["class", "children"]);

  return (
    <KobalteDropdownMenu.SubTrigger
      {...others}
      class={cn(dropdownSubTriggerStyles, local.class)}
    >
      {local.children}
      <ChevronRightIcon class="h-3.5 w-3.5 shrink-0" />
    </KobalteDropdownMenu.SubTrigger>
  );
};
