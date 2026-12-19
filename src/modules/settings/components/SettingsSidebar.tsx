import { createMemo, createSignal, For } from "solid-js";
import { SearchField } from "@/shared/ui/search-field";
import { SETTINGS_NAVIGATION_ITEMS } from "../config/settingsNavigation";
import type { SettingsSectionId } from "../types/settings.types";
import { SettingsNavItem } from "./SettingsNavItem";

type SettingsSidebarProps = {
  activeSection: SettingsSectionId;
  onSelect: (section: SettingsSectionId) => void;
};

export const SettingsSidebar = (props: SettingsSidebarProps) => {
  const [query, setQuery] = createSignal("");

  const filteredItems = createMemo(() => {
    const keyword = query().trim().toLowerCase();

    if (!keyword) {
      return SETTINGS_NAVIGATION_ITEMS;
    }

    return SETTINGS_NAVIGATION_ITEMS.filter((item) =>
      item.label.toLowerCase().includes(keyword),
    );
  });

  return (
    <aside class="flex w-52 shrink-0 flex-col gap-3">
      <SearchField
        value={query()}
        onInput={setQuery}
        ariaLabel="搜索设置"
        placeholder="搜索设置"
        buttonLabel="搜索设置"
      />
      <nav class="flex flex-col gap-1">
        <For each={filteredItems()}>
          {(item) => (
            <SettingsNavItem
              item={item}
              active={props.activeSection === item.id}
              onSelect={props.onSelect}
            />
          )}
        </For>
      </nav>
    </aside>
  );
};
