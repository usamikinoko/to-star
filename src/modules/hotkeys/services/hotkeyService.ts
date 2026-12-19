import type { HotkeyRegistration } from "../types/hotkeys.types";
import { matchesHotkey, parseHotkey, type ParsedHotkey } from "../utils/hotkeyMatcher";

type HotkeyEntry = {
  parsed: ParsedHotkey;
  handler: () => void;
};

export const createHotkeyService = () => {
  const entries: HotkeyEntry[] = [];

  const register = (registration: HotkeyRegistration) => {
    const entry: HotkeyEntry = {
      parsed: parseHotkey(registration.combo),
      handler: registration.handler,
    };
    entries.push(entry);

    return () => {
      const index = entries.indexOf(entry);
      if (index >= 0) {
        entries.splice(index, 1);
      }
    };
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.repeat || event.isComposing) {
      return;
    }

    const matched = entries.find((entry) => matchesHotkey(event, entry.parsed));

    if (!matched) {
      return;
    }

    event.preventDefault();
    matched.handler();
  };

  const attach = () => {
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  };

  return { register, attach };
};
