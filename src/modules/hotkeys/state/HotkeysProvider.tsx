import { useLocation, useNavigate } from "@solidjs/router";
import {
  createContext,
  createSignal,
  onMount,
  useContext,
  type Accessor,
  type ParentProps,
} from "solid-js";
import { isSettingPath } from "@/app/router/history/routeHistory";
import { APP_ROUTES } from "@/shared/config/routes";
import { tabStore } from "@/modules/tabs/state/tabStore";
import { toggleGlobalSearch } from "@/modules/global-search/state/globalSearchStore";
import {
  DEFAULT_HOTKEY_BINDINGS,
  HOTKEY_DEFINITIONS,
  HOTKEY_IDS,
} from "../config/hotkeys.config";
import { useHotkeys } from "../hooks/useHotkeys";
import {
  loadStoredShortcutBindings,
  saveStoredShortcutBindings,
} from "../services/shortcutPersistence";
import type {
  HotkeyBindings,
  HotkeyDefinition,
  ShortcutBindingRecord,
} from "../types/hotkeys.types";
import { isValidHotkeyCombo, normalizeHotkeyCombo } from "../utils/hotkeyCombo";

type HotkeysContextValue = {
  bindings: Accessor<HotkeyBindings>;
  updateBinding: (id: string, combo: string) => Promise<void>;
  resetBinding: (id: string) => Promise<void>;
  findConflict: (combo: string, excludeId?: string) => HotkeyDefinition | undefined;
};

const HotkeysContext = createContext<HotkeysContextValue>();

const resolveBindings = (stored: ShortcutBindingRecord[]): HotkeyBindings => {
  const next: HotkeyBindings = { ...DEFAULT_HOTKEY_BINDINGS };

  for (const record of stored) {
    if (record.id in next && typeof record.combo === "string" && record.combo.trim()) {
      next[record.id] = normalizeHotkeyCombo(record.combo);
    }
  }

  return next;
};

const toRecords = (bindings: HotkeyBindings): ShortcutBindingRecord[] =>
  HOTKEY_DEFINITIONS.map((definition) => ({
    id: definition.id,
    combo: bindings[definition.id] ?? definition.combo,
  }));

export const HotkeysProvider = (props: ParentProps) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [bindings, setBindings] = createSignal<HotkeyBindings>({
    ...DEFAULT_HOTKEY_BINDINGS,
  });

  onMount(async () => {
    try {
      const stored = await loadStoredShortcutBindings();
      setBindings(resolveBindings(stored));
    } catch {
      setBindings({ ...DEFAULT_HOTKEY_BINDINGS });
    }
  });

  const toggleSettings = () => {
    if (isSettingPath(location.pathname)) {
      navigate(tabStore.takePreviousPath());
      return;
    }

    navigate(APP_ROUTES.setting);
  };

  useHotkeys(() => {
    const registrations: { combo: string; handler: () => void }[] = [];
    const settingsCombo = bindings()[HOTKEY_IDS.openSettings];
    const searchCombo = bindings()[HOTKEY_IDS.openSearch];

    if (settingsCombo) {
      registrations.push({ combo: settingsCombo, handler: toggleSettings });
    }

    if (searchCombo) {
      registrations.push({ combo: searchCombo, handler: toggleGlobalSearch });
    }

    return registrations;
  });

  const findConflict = (combo: string, excludeId?: string) => {
    const normalized = normalizeHotkeyCombo(combo);
    const current = bindings();

    return HOTKEY_DEFINITIONS.find(
      (definition) =>
        definition.id !== excludeId &&
        normalizeHotkeyCombo(current[definition.id] ?? definition.combo) === normalized,
    );
  };

  const updateBinding = async (id: string, combo: string) => {
    const normalized = normalizeHotkeyCombo(combo);

    if (!isValidHotkeyCombo(normalized)) {
      throw new Error("快捷键至少需要包含 Ctrl、Alt 或 Shift");
    }

    const conflict = findConflict(normalized, id);

    if (conflict) {
      throw new Error(`与「${conflict.label}」冲突`);
    }

    const next = { ...bindings(), [id]: normalized };
    await saveStoredShortcutBindings(toRecords(next));
    setBindings(next);
  };

  const resetBinding = async (id: string) => {
    const definition = HOTKEY_DEFINITIONS.find((item) => item.id === id);

    if (!definition) {
      return;
    }

    await updateBinding(id, definition.combo);
  };

  const value: HotkeysContextValue = {
    bindings,
    updateBinding,
    resetBinding,
    findConflict,
  };

  return <HotkeysContext.Provider value={value}>{props.children}</HotkeysContext.Provider>;
};

export const useHotkeysContext = () => {
  const context = useContext(HotkeysContext);

  if (!context) {
    throw new Error("useHotkeysContext must be used within HotkeysProvider");
  }

  return context;
};
