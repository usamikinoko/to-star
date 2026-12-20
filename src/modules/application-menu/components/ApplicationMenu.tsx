import { useNavigate } from "@solidjs/router";
import { For, Show } from "solid-js";
import { formatHotkeyKeys } from "@/modules/hotkeys/utils/hotkeyFormatter";
import { tabStore } from "@/modules/tabs/state/tabStore";
import { closeWindow } from "@/modules/window-controls/services/windowControlService";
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
import { MenuIcon } from "@/shared/ui/icons/AppIcons";
import { APPLICATION_MENU_SECTIONS } from "../config/menu.config";
import { openDevtools, openRepository } from "../services/appCommands";
import {
  copySelection,
  cutSelection,
  pasteSelection,
  restoreFocusOnClose,
} from "../services/clipboardService";
import type { ApplicationMenuItem } from "../types/menu.types";

const MenuKeycap = (props: { label: string }) => (
  <span class="flex h-5 min-w-5 items-center justify-center rounded-[3px] bg-secondary px-1.5 text-[11px] font-medium leading-none text-secondary-foreground">
    {props.label}
  </span>
);

export const ApplicationMenu = () => {
  const navigate = useNavigate();

  const newSession = () => {
    const tab = tabStore.addTab();

    if (tab) {
      navigate(tab.path);
    }
  };

  const selectItem = (item: ApplicationMenuItem) => {
    if (item.href) {
      navigate(item.href);
      return;
    }

    switch (item.id) {
      case "new-session":
        newSession();
        break;
      case "close-window":
        void closeWindow();
        break;
      case "copy":
        void copySelection();
        break;
      case "paste":
        void pasteSelection();
        break;
      case "cut":
        void cutSelection();
        break;
      case "repository":
        void openRepository();
        break;
      case "devtools":
        void openDevtools();
        break;
    }
  };

  return (
    <DropdownMenu placement="bottom-start">
      <DropdownMenuTrigger aria-label="菜单" class="h-8 w-8 rounded-[4px] py-0">
        <MenuIcon class="h-4 w-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent class="w-44" onCloseAutoFocus={restoreFocusOnClose}>
        <DropdownMenuGroup>
          <For each={APPLICATION_MENU_SECTIONS}>
            {(section) => (
              <DropdownMenuSub gutter={6}>
                <DropdownMenuSubTrigger>{section.label}</DropdownMenuSubTrigger>
                <DropdownMenuSubContent class="min-w-40">
                  <For each={section.items}>
                    {(item) => (
                      <DropdownMenuItem
                        class="justify-between gap-4"
                        onSelect={() => selectItem(item)}
                      >
                        <span class="flex-1">{item.label}</span>
                        <Show when={item.shortcut}>
                          {(shortcut) => (
                            <span class="flex shrink-0 items-center gap-1">
                              <For each={formatHotkeyKeys(shortcut())}>
                                {(key) => <MenuKeycap label={key} />}
                              </For>
                            </span>
                          )}
                        </Show>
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
