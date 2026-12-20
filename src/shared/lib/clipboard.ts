import { isTauriRuntime } from "./backend";

const invokeClipboard = async <T,>(command: string, args?: Record<string, unknown>) => {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(command, args);
};

export const writeClipboardText = async (text: string) => {
  if (isTauriRuntime()) {
    try {
      await invokeClipboard<void>("clipboard_write", { text });
      return true;
    } catch {}
  }

  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
};

export const readClipboardText = async () => {
  if (isTauriRuntime()) {
    try {
      return await invokeClipboard<string>("clipboard_read");
    } catch {
      return navigator.clipboard.readText();
    }
  }

  return navigator.clipboard.readText();
};
