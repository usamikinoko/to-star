import { getHotkeyKeyFromEvent } from "./hotkeyKey";

export type ParsedHotkey = {
  key: string;
  ctrl: boolean;
  alt: boolean;
  shift: boolean;
  meta: boolean;
};

export const parseHotkey = (combo: string): ParsedHotkey => {
  const tokens = combo
    .toLowerCase()
    .split("+")
    .map((token) => token.trim())
    .filter(Boolean);
  const key = tokens[tokens.length - 1] ?? "";
  const modifiers = new Set(tokens.slice(0, -1));

  return {
    key,
    ctrl: modifiers.has("ctrl"),
    alt: modifiers.has("alt"),
    shift: modifiers.has("shift"),
    meta: modifiers.has("meta"),
  };
};

export const matchesHotkey = (event: KeyboardEvent, parsed: ParsedHotkey) => {
  if (
    event.ctrlKey !== parsed.ctrl ||
    event.altKey !== parsed.alt ||
    event.shiftKey !== parsed.shift ||
    event.metaKey !== parsed.meta
  ) {
    return false;
  }

  return getHotkeyKeyFromEvent(event) === parsed.key;
};
