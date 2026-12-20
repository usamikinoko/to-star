import { onCleanup, onMount } from "solid-js";
import { buildHotkeyComboFromEvent } from "@/modules/hotkeys/utils/hotkeyCombo";
import { MODIFIER_KEY_NAMES } from "@/modules/hotkeys/utils/hotkeyKey";

type ShortcutRecorderProps = {
  onCancel: () => void;
  onCapture: (combo: string) => void;
};

export const ShortcutRecorder = (props: ShortcutRecorderProps) => {
  onMount(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();

      if (event.repeat) {
        return;
      }

      if (event.key === "Escape") {
        props.onCancel();
        return;
      }

      if (MODIFIER_KEY_NAMES.has(event.key)) {
        return;
      }

      const combo = buildHotkeyComboFromEvent(event);

      if (combo) {
        props.onCapture(combo);
      }
    };

    window.addEventListener("keydown", handleKeyDown, true);

    onCleanup(() => {
      window.removeEventListener("keydown", handleKeyDown, true);
    });
  });

  return (
    <div class="flex h-8 items-center rounded-[4px] border border-ring bg-card px-3 text-[13px] leading-5 text-muted-foreground">
      按下快捷键…
    </div>
  );
};
