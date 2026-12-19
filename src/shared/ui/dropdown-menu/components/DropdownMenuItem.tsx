import { DropdownMenu as KobalteDropdownMenu } from "@kobalte/core/dropdown-menu";
import { splitProps, type ComponentProps } from "solid-js";
import { cn } from "@/shared/lib/utils";
import { dropdownItemStyles } from "../styles/dropdownMenuStyles";

export const DropdownMenuItem = (
  props: ComponentProps<typeof KobalteDropdownMenu.Item>,
) => {
  const [local, others] = splitProps(props, ["class"]);

  return (
    <KobalteDropdownMenu.Item
      {...others}
      class={cn(dropdownItemStyles, local.class)}
    />
  );
};
