export type HotkeyDefinition = {
  id: string;
  group: string;
  label: string;
  combo: string;
};

export type HotkeyGroupDefinition = {
  id: string;
  label: string;
};

export type HotkeyRegistration = {
  combo: string;
  handler: () => void;
};

export type ShortcutBindingRecord = {
  id: string;
  combo: string;
};

export type HotkeyBindings = Record<string, string>;
