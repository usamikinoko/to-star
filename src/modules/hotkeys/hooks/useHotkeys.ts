import { createEffect, onCleanup, onMount } from "solid-js";
import { createHotkeyService } from "../services/hotkeyService";
import type { HotkeyRegistration } from "../types/hotkeys.types";

export const useHotkeys = (getRegistrations: () => HotkeyRegistration[]) => {
  const service = createHotkeyService();

  onMount(() => {
    const detach = service.attach();
    onCleanup(detach);
  });

  createEffect(() => {
    const disposers = getRegistrations().map((registration) => service.register(registration));
    onCleanup(() => disposers.forEach((dispose) => dispose()));
  });
};
