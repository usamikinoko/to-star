import { DropdownMenu as KobalteDropdownMenu } from "@kobalte/core/dropdown-menu";
import { splitProps, type ComponentProps } from "solid-js";
import { cn } from "@/shared/lib/utils";
import { dropdownContentStyles, dropdownSubContentStyles } from "../styles/dropdownMenuStyles";

export const DropdownMenuContent = (
  props: ComponentProps<typeof KobalteDropdownMenu.Content>,
) => {
  const [local, others] = splitProps(props, ["class"]);

  return (
    <KobalteDropdownMenu.Portal>
      <KobalteDropdownMenu.Content
        data-slot="dropdown-content"
        {...others}
        class={cn(dropdownContentStyles, local.class)}
      />
    </KobalteDropdownMenu.Portal>
  );
};

export const DropdownMenuSubContent = (
  props: ComponentProps<typeof KobalteDropdownMenu.SubContent>,
) => {
  const [local, others] = splitProps(props, ["class"]);

  return (
    <KobalteDropdownMenu.Portal>
      <KobalteDropdownMenu.SubContent
        data-slot="dropdown-sub-content"
        {...others}
        class={cn(dropdownSubContentStyles, local.class)}
      />
    </KobalteDropdownMenu.Portal>
  );
};
