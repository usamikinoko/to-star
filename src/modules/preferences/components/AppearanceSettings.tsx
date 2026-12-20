import { For } from "solid-js";
import { logError } from "@/modules/logging/services/logger";
import { notifyError } from "@/modules/message/state/messageStore";
import { getErrorMessage } from "@/shared/lib/backend";
import { cn } from "@/shared/lib/utils";
import { settingsStyles } from "@/modules/settings/styles/settingsStyles";
import { appearanceConfig, updateAppearanceConfig } from "../state/preferencesStore";
import type { ThemeMode } from "../types/preferences.types";

type ThemeOption = {
  value: ThemeMode;
  label: string;
  description: string;
  preview: "light" | "dark" | "system";
};

const THEMES: ThemeOption[] = [
  { value: "light", label: "浅色", description: "明亮柔和的灰白界面", preview: "light" },
  { value: "dark", label: "深色", description: "低亮度深灰界面", preview: "dark" },
  { value: "system", label: "跟随系统", description: "随系统外观自动切换", preview: "system" },
];

const Swatch = (props: { tone: "light" | "dark" }) => (
  <div
    class={cn(
      "flex h-14 w-full items-center gap-2 rounded-[3px] border px-3",
      props.tone === "dark"
        ? "border-[#343434] bg-[#171717]"
        : "border-[#d8d8d8] bg-[#efefef]",
    )}
  >
    <span
      class={cn(
        "flex h-7 w-16 flex-col justify-center gap-1 rounded-[3px] border px-2",
        props.tone === "dark"
          ? "border-[#343434] bg-[#202020]"
          : "border-[#d8d8d8] bg-[#fcfcfc]",
      )}
    >
      <span
        class={cn(
          "block h-1 w-8 rounded-full",
          props.tone === "dark" ? "bg-[#9a9a9a]" : "bg-[#c1c1c1]",
        )}
      />
      <span
        class={cn(
          "block h-1 w-4 rounded-full",
          props.tone === "dark" ? "bg-[#4a4a4a]" : "bg-[#dadada]",
        )}
      />
    </span>
    <span
      class={cn(
        "ml-auto h-6 w-6 rounded-full border",
        props.tone === "dark"
          ? "border-[#3d3d3d] bg-[#a8a8a8]"
          : "border-[#d0d0d0] bg-[#686868]",
      )}
    />
  </div>
);

export const AppearanceSettings = () => {
  const select = async (theme: ThemeMode) => {
    if (appearanceConfig().theme === theme) {
      return;
    }

    try {
      await updateAppearanceConfig({ theme });
    } catch (error) {
      const message = getErrorMessage(error);
      logError("appearance", `保存外观设置失败：${message}`);
      notifyError(message);
    }
  };

  return (
    <div class={settingsStyles.page}>
      <header class={settingsStyles.header}>
        <h2 class={settingsStyles.pageTitle}>外观</h2>
        <p class={settingsStyles.pageSubtitle}>选择界面主题，主题会立即应用并保存在本地</p>
      </header>

      <section class={settingsStyles.section}>
        <h3 class={settingsStyles.sectionTitle}>界面主题</h3>
        <div class="grid grid-cols-3 gap-4">
          <For each={THEMES}>
            {(option) => {
              const active = () => appearanceConfig().theme === option.value;

              return (
                <button
                  type="button"
                  aria-pressed={active()}
                  class={cn(
                    "flex flex-col gap-3 rounded-[4px] border bg-card p-3 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/40",
                    active()
                      ? "border-ring shadow-soft"
                      : "border-border hover:border-input hover:bg-accent/40",
                  )}
                  onClick={() => void select(option.value)}
                >
                  {option.preview === "system" ? (
                    <div class="grid grid-cols-2 gap-2">
                      <Swatch tone="light" />
                      <Swatch tone="dark" />
                    </div>
                  ) : (
                    <Swatch tone={option.preview} />
                  )}
                  <div class="flex flex-col gap-1">
                    <span class={settingsStyles.label}>{option.label}</span>
                    <span class={settingsStyles.description}>{option.description}</span>
                  </div>
                </button>
              );
            }}
          </For>
        </div>
      </section>
    </div>
  );
};
