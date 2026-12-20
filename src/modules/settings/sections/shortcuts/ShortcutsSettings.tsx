import { createMemo, createSignal, For } from "solid-js";
import { HOTKEY_DEFINITIONS, HOTKEY_GROUPS } from "@/modules/hotkeys/config/hotkeys.config";
import { useHotkeysContext } from "@/modules/hotkeys/state/HotkeysProvider";
import type { HotkeyDefinition } from "@/modules/hotkeys/types/hotkeys.types";
import { formatHotkeyKeys } from "@/modules/hotkeys/utils/hotkeyFormatter";
import { getErrorMessage } from "@/shared/lib/backend";
import { SearchField } from "@/shared/ui/search-field";
import { settingsStyles } from "@/modules/settings/styles/settingsStyles";
import { ShortcutGroupCard, type ShortcutGroupData } from "./components/ShortcutGroupCard";

const matchesShortcut = (
  item: HotkeyDefinition,
  combo: string,
  groupLabel: string,
  keyword: string,
) => {
  if (!keyword) {
    return true;
  }

  const formattedKeys = formatHotkeyKeys(combo).join(" ").toLowerCase();

  return (
    item.label.toLowerCase().includes(keyword) ||
    combo.toLowerCase().includes(keyword) ||
    formattedKeys.includes(keyword) ||
    groupLabel.toLowerCase().includes(keyword)
  );
};

export const ShortcutsSettings = () => {
  const { bindings, updateBinding, resetBinding } = useHotkeysContext();
  const [query, setQuery] = createSignal("");
  const [recordingId, setRecordingId] = createSignal<string | null>(null);
  const [rowError, setRowError] = createSignal<{ id: string; message: string } | null>(null);

  const filteredGroups = createMemo<ShortcutGroupData[]>(() => {
    const keyword = query().trim().toLowerCase();

    return HOTKEY_GROUPS.map((group) => ({
      id: group.id,
      label: group.label,
      items: HOTKEY_DEFINITIONS.filter((item) => {
        const combo = bindings()[item.id] ?? item.combo;
        return item.group === group.id && matchesShortcut(item, combo, group.label, keyword);
      }),
    })).filter((group) => group.items.length > 0);
  });

  const handleQueryChange = (value: string) => {
    setQuery(value);
    setRecordingId(null);
    setRowError(null);
  };

  const startRecording = (id: string) => {
    setRowError(null);
    setRecordingId(id);
  };

  const cancelRecording = () => {
    setRecordingId(null);
    setRowError(null);
  };

  const handleCapture = async (id: string, combo: string) => {
    try {
      await updateBinding(id, combo);
      setRowError(null);
      setRecordingId(null);
    } catch (error) {
      setRowError({ id, message: getErrorMessage(error) });
    }
  };

  const handleReset = async (id: string) => {
    try {
      await resetBinding(id);
      setRowError(null);
      setRecordingId(null);
    } catch (error) {
      setRowError({ id, message: getErrorMessage(error) });
    }
  };

  return (
    <div class={settingsStyles.page}>
      <header class={settingsStyles.header}>
        <h2 class={settingsStyles.pageTitle}>快捷键设置</h2>
        <p class={settingsStyles.pageSubtitle}>自定义常用快捷键</p>
      </header>
      <SearchField
        value={query()}
        onInput={handleQueryChange}
        ariaLabel="搜索快捷键"
        placeholder="搜索快捷键"
        buttonLabel="搜索快捷键"
      />
      <div class="flex flex-col gap-6">
        <For each={filteredGroups()}>
          {(group) => (
            <ShortcutGroupCard
              group={group}
              bindings={bindings()}
              recordingId={recordingId()}
              error={rowError()}
              onStartRecord={startRecording}
              onCancelRecord={cancelRecording}
              onCapture={handleCapture}
              onReset={handleReset}
            />
          )}
        </For>
      </div>
    </div>
  );
};
