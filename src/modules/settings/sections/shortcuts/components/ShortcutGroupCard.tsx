import { For } from "solid-js";
import type { HotkeyBindings, HotkeyDefinition } from "@/modules/hotkeys/types/hotkeys.types";
import { ShortcutRow } from "./ShortcutRow";

export type ShortcutGroupData = {
  id: string;
  label: string;
  items: HotkeyDefinition[];
};

type ShortcutGroupCardProps = {
  group: ShortcutGroupData;
  bindings: HotkeyBindings;
  recordingId: string | null;
  error: { id: string; message: string } | null;
  onStartRecord: (id: string) => void;
  onCancelRecord: () => void;
  onCapture: (id: string, combo: string) => void;
  onReset: (id: string) => void;
};

export const ShortcutGroupCard = (props: ShortcutGroupCardProps) => (
  <section>
    <h3 class="mb-2 text-sm font-semibold text-foreground">{props.group.label}</h3>
    <div class="overflow-hidden rounded-[4px] border border-border bg-card shadow-soft">
      <For each={props.group.items}>
        {(item, index) => {
          const combo = () => props.bindings[item.id] ?? item.combo;

          return (
            <ShortcutRow
              item={item}
              combo={combo()}
              modified={combo() !== item.combo}
              divided={index() > 0}
              recording={props.recordingId === item.id}
              error={props.error?.id === item.id ? props.error.message : undefined}
              onStartRecord={() => props.onStartRecord(item.id)}
              onCancelRecord={props.onCancelRecord}
              onCapture={(value) => props.onCapture(item.id, value)}
              onReset={() => props.onReset(item.id)}
            />
          );
        }}
      </For>
    </div>
  </section>
);
