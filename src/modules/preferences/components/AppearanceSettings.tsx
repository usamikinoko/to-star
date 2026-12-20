import { For } from "solid-js";
import { logError } from "@/modules/logging/services/logger";
import { notifyError } from "@/modules/message/state/messageStore";
import { getErrorMessage } from "@/shared/lib/backend";
import { cn } from "@/shared/lib/utils";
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
      "flex h-14 w-full items-center gap-1.5 rounded-[3px] border px-2.5",
      props.tone === "dark"
        ? "border-[#343434] bg-[#171717]"
        : "border-[#e3e3e3] bg-[#f0f0f0]",
    )}
  >
    <span
      class={cn(
        "flex h-6 w-14 flex-col justify-center gap-1 rounded-[2px] border px-1.5",
        props.tone === "dark"
          ? "border-[#343434] bg-[#202020]"
          : "border-[#e3e3e3] bg-[#fefefe]",
      )}
    >
      <span
        class={cn(
          "block h-1 w-7 rounded-full",
          props.tone === "dark" ? "bg-[#9a9a9a]" : "bg-[#b5b5b5]",
        )}
      />
      <span
        class={cn(
          "block h-1 w-4 rounded-full",
          props.tone === "dark" ? "bg-[#4a4a4a]" : "bg-[#d8d8d8]",
        )}
      />
    </span>
    <span
      class={cn(
        "ml-auto h-6 w-6 rounded-full border",
        props.tone === "dark"
          ? "border-[#3d3d3d] bg-[#a8a8a8]"
          : "border-[#dddddd] bg-[#808080]",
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
    <div class="flex w-full flex-col gap-5">
      <header class="flex flex-col">
        <h2 class="text-[18px] font-bold leading-7 text-foreground">外观</h2>
        <p class="mt-0.5 text-sm text-muted-foreground">选择界面主题，主题会立即应用并保存在本地</p>
      </header>

      <section class="flex flex-col">
        <h3 class="mb-2 text-sm font-semibold leading-5 text-foreground">界面主题</h3>
        <div class="grid grid-cols-3 gap-3">
          <For each={THEMES}>
            {(option) => {
              const active = () => appearanceConfig().theme === option.value;

              return (
                <button
                  type="button"
                  aria-pressed={active()}
                  class={cn(
                    "flex flex-col gap-2 rounded-[4px] border bg-card p-2.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/40",
                    active()
                      ? "border-ring shadow-soft"
                      : "border-border hover:border-input hover:bg-accent/40",
                  )}
                  onClick={() => void select(option.value)}
                >
                  {option.preview === "system" ? (
                    <div class="grid grid-cols-2 gap-1">
                      <Swatch tone="light" />
                      <Swatch tone="dark" />
                    </div>
                  ) : (
                    <Swatch tone={option.preview} />
                  )}
                  <div class="flex flex-col gap-0.5">
                    <span class="text-sm font-medium text-foreground">{option.label}</span>
                    <span class="text-sm leading-5 text-muted-foreground">
                      {option.description}
                    </span>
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
