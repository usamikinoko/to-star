import { useNavigate } from "@solidjs/router";
import { For } from "solid-js";
import { MenuIcon } from "@/shared/ui/icons/AppIcons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
import { APPLICATION_MENU_SECTIONS } from "../config/menu.config";

export const ApplicationMenu = () => {
  const navigate = useNavigate();

  const selectItem = (href?: string) => {
    if (href) {
      navigate(href);
    }
  };

  return (
    <DropdownMenu placement="bottom-start">
      <DropdownMenuTrigger aria-label="菜单" class="h-6 w-6 rounded-[4px] py-0">
        <MenuIcon class="h-3.5 w-3.5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent class="w-44">
        <DropdownMenuGroup>
          <For each={APPLICATION_MENU_SECTIONS}>
            {(section) => (
              <DropdownMenuSub gutter={6}>
                <DropdownMenuSubTrigger>{section.label}</DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  <For each={section.items}>
                    {(item) => (
                      <DropdownMenuItem onSelect={() => selectItem(item.href)}>
                        {item.label}
                      </DropdownMenuItem>
                    )}
                  </For>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            )}
          </For>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
