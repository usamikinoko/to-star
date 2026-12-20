import type { Window } from "@tauri-apps/api/window";

type WindowAction = (appWindow: Window) => Promise<void>;

const runWindowAction = async (action: WindowAction) => {
  try {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    await action(getCurrentWindow());
  } catch {
    return;
  }
};

export const minimizeWindow = () =>
  runWindowAction((appWindow) => appWindow.minimize());

export const toggleMaximizeWindow = () =>
  runWindowAction((appWindow) => appWindow.toggleMaximize());

export const startDraggingWindow = () =>
  runWindowAction((appWindow) => appWindow.startDragging());

export const closeWindow = () =>
  runWindowAction((appWindow) => appWindow.close());
