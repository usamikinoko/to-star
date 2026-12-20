import type { HotkeyDefinition, HotkeyGroupDefinition } from "../types/hotkeys.types";

export const HOTKEY_IDS = {
  openSettings: "open-settings",
  openSearch: "open-search",
} as const;

export const HOTKEY_COMBOS = {
  openSettings: "ctrl+,",
  openSearch: "ctrl+k",
} as const;

export const HOTKEY_GROUPS: HotkeyGroupDefinition[] = [
  { id: "navigation", label: "导航" },
];

export const HOTKEY_DEFINITIONS: HotkeyDefinition[] = [
  {
    id: HOTKEY_IDS.openSettings,
    group: "navigation",
    label: "打开设置",
    combo: HOTKEY_COMBOS.openSettings,
  },
  {
    id: HOTKEY_IDS.openSearch,
    group: "navigation",
    label: "全局搜索",
    combo: HOTKEY_COMBOS.openSearch,
  },
];

export const DEFAULT_HOTKEY_BINDINGS: Record<string, string> = {
  [HOTKEY_IDS.openSettings]: HOTKEY_COMBOS.openSettings,
  [HOTKEY_IDS.openSearch]: HOTKEY_COMBOS.openSearch,
};
