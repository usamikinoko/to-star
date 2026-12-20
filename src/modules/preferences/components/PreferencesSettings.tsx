import { For } from "solid-js";
import { logError } from "@/modules/logging/services/logger";
import { notifyError } from "@/modules/message/state/messageStore";
import { getErrorMessage } from "@/shared/lib/backend";
import { cn } from "@/shared/lib/utils";
import { uiPreferences, updateUiPreferences } from "../state/preferencesStore";
import type { UiPreferences } from "../types/preferences.types";

type PreferenceRow = {
  key: keyof UiPreferences;
  label: string;
  description: string;
};

const ROWS: PreferenceRow[] = [
  {
    key: "showUsageFooter",
    label: "显示会话用量栏",
    description: "在工作区底部显示轮次、Token 用量与耗时统计",
  },
  {
    key: "showContextMeter",
    label: "显示上下文占用",
    description: "在会话用量栏展示上下文预算进度与估算占用",
  },
  {
    key: "enterToSend",
    label: "Enter 发送消息",
    description: "开启后 Enter 发送、Shift+Enter 换行；关闭后使用 Ctrl+Enter 发送",
  },
];

export const PreferencesSettings = () => {
  const toggle = async (key: keyof UiPreferences) => {
    try {
      await updateUiPreferences({ ...uiPreferences(), [key]: !uiPreferences()[key] });
    } catch (error) {
      const message = getErrorMessage(error);
      logError("preferences", `保存偏好设置失败：${message}`);
      notifyError(message);
    }
  };

  return (
    <div class="flex w-full flex-col gap-5">
      <header class="flex flex-col">
        <h2 class="text-[18px] font-bold leading-7 text-foreground">偏好设置</h2>
        <p class="mt-0.5 text-sm text-muted-foreground">调整工作区使用偏好与输入习惯</p>
      </header>

      <section class="flex flex-col">
        <h3 class="mb-2 text-sm font-semibold leading-5 text-foreground">工作区与输入</h3>
        <div class="overflow-hidden rounded-[4px] border border-border bg-card shadow-soft">
          <For each={ROWS}>
            {(row, index) => (
              <div
                class={cn(
                  "flex items-center justify-between gap-4 px-3.5 py-3",
                  index() > 0 && "border-t border-border",
                )}
              >
                <div class="flex min-w-0 flex-col gap-0.5">
                  <span class="text-sm font-medium text-foreground">{row.label}</span>
                  <span class="text-sm text-muted-foreground">{row.description}</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={uiPreferences()[row.key]}
                  aria-label={row.label}
                  class={cn(
                    "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/40",
                    uiPreferences()[row.key]
                      ? "border-primary bg-primary"
                      : "border-border bg-muted",
                  )}
                  onClick={() => void toggle(row.key)}
                >
                  <span
                    class={cn(
                      "inline-block h-3.5 w-3.5 rounded-full bg-card shadow-sm transition-transform",
                      uiPreferences()[row.key] ? "translate-x-[18px]" : "translate-x-[2px]",
                    )}
                  />
                </button>
              </div>
            )}
          </For>
        </div>
      </section>
    </div>
  );
};
