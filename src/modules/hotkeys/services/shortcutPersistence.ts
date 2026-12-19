import { invokeBackend } from "@/shared/lib/backend";
import type { ShortcutBindingRecord } from "../types/hotkeys.types";

const STORAGE_KEY = "to-star.shortcuts";

const readFallback = (): ShortcutBindingRecord[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];

    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed.filter(
      (item): item is ShortcutBindingRecord =>
        Boolean(item) && typeof item.id === "string" && typeof item.combo === "string",
    );
  } catch {
    return [];
  }
};

export const loadStoredShortcutBindings = () =>
  invokeBackend<ShortcutBindingRecord[]>("get_shortcut_bindings", undefined, async () =>
    readFallback(),
  );

export const saveStoredShortcutBindings = (bindings: ShortcutBindingRecord[]) =>
  invokeBackend<void>("save_shortcut_bindings", { bindings }, async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(bindings));
  });
