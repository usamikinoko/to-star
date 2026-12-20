import { isTauriRuntime } from "@/shared/lib/backend";

const runAppCommand = async (command: string) => {
  if (!isTauriRuntime()) {
    return;
  }

  try {
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke<void>(command);
  } catch {
    return;
  }
};

export const openRepository = () => runAppCommand("open_repository");

export const openDevtools = () => runAppCommand("open_devtools");
