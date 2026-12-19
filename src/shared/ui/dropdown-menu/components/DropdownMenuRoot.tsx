import { DropdownMenu as KobalteDropdownMenu } from "@kobalte/core/dropdown-menu";
import { splitProps, type ComponentProps } from "solid-js";
import { cn } from "@/shared/lib/utils";
import { buttonVariants } from "@/shared/ui/button";
import {
  dropdownLabelStyles,
  dropdownSeparatorStyles,
} from "../styles/dropdownMenuStyles";

export const DropdownMenu = KobalteDropdownMenu;
export const DropdownMenuGroup = KobalteDropdownMenu.Group;

export const DropdownMenuTrigger = (props: ComponentProps<typeof KobalteDropdownMenu.Trigger>) => {
  const [local, others] = splitProps(props, ["class"]);

  return (
    <KobalteDropdownMenu.Trigger
      {...others}
      class={cn(buttonVariants({ variant: "ghost", size: "icon" }), local.class)}
    />
  );
};

export const DropdownMenuLabel = (
  props: ComponentProps<typeof KobalteDropdownMenu.GroupLabel>,
) => {
  const [local, others] = splitProps(props, ["class"]);

  return (
    <KobalteDropdownMenu.GroupLabel
      {...others}
      class={cn(dropdownLabelStyles, local.class)}
    />
  );
};

export const DropdownMenuSeparator = (
  props: ComponentProps<typeof KobalteDropdownMenu.Separator>,
) => {
  const [local, others] = splitProps(props, ["class"]);

  return (
    <KobalteDropdownMenu.Separator
      {...others}
      class={cn(dropdownSeparatorStyles, local.class)}
    />
  );
};
