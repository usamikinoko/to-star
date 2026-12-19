import { getHotkeyKeyFromEvent, MODIFIER_KEY_NAMES } from "./hotkeyKey";

const allowedModifiers = new Set(["ctrl", "alt", "shift", "meta"]);

export const normalizeHotkeyCombo = (combo: string) =>
  combo
    .toLowerCase()
    .split("+")
    .map((token) => token.trim())
    .filter(Boolean)
    .join("+");

export const isValidHotkeyCombo = (combo: string) => {
  const tokens = normalizeHotkeyCombo(combo).split("+").filter(Boolean);

  if (tokens.length < 2) {
    return false;
  }

  const key = tokens[tokens.length - 1];
  const modifiers = tokens.slice(0, -1);

  if (modifiers.some((modifier) => !allowedModifiers.has(modifier))) {
    return false;
  }

  if (new Set(modifiers).size !== modifiers.length) {
    return false;
  }

  return key.length > 0 && key.length <= 32 && !allowedModifiers.has(key) && !/\s/.test(key);
};

export const buildHotkeyComboFromEvent = (event: KeyboardEvent): string | null => {
  if (MODIFIER_KEY_NAMES.has(event.key)) {
    return null;
  }

  const modifiers: string[] = [];

  if (event.ctrlKey) {
    modifiers.push("ctrl");
  }

  if (event.altKey) {
    modifiers.push("alt");
  }

  if (event.shiftKey) {
    modifiers.push("shift");
  }

  if (event.metaKey) {
    modifiers.push("meta");
  }

  const key = getHotkeyKeyFromEvent(event);

  if (!key) {
    return null;
  }

  return [...modifiers, key].join("+");
};
