import { createSignal, onMount, Show } from "solid-js";
import { logError } from "@/modules/logging/services/logger";
import { notifyError } from "@/modules/message/state/messageStore";
import { getErrorMessage } from "@/shared/lib/backend";
import { cn } from "@/shared/lib/utils";
import { NumberInput } from "@/shared/ui/number-input";
import { SelectField } from "@/shared/ui/select";
import { settingsStyles } from "@/modules/settings/styles/settingsStyles";
import {
  DEFAULT_CONTEXT_CONFIG,
  getContextConfig,
  normalizeContextConfig,
  saveContextConfig,
} from "../services/contextService";
import type { ContextConfig, TrimStrategy } from "../types/context.types";

const STRATEGY_OPTIONS = [
  { value: "summary", label: "摘要压缩" },
  { value: "recent", label: "仅保留最近" },
];

export const ContextSettings = () => {
  const [config, setConfig] = createSignal<ContextConfig>({ ...DEFAULT_CONTEXT_CONFIG });
  const [budgetDraft, setBudgetDraft] = createSignal("0");
  const [outputDraft, setOutputDraft] = createSignal("0");
  const [loading, setLoading] = createSignal(true);
  const [saving, setSaving] = createSignal(false);
  let saveSeq = 0;

  const syncDrafts = (next: ContextConfig) => {
    setBudgetDraft(String(next.budgetTokens));
    setOutputDraft(String(next.maxOutputTokens));
  };

  onMount(async () => {
    try {
      const stored = normalizeContextConfig(await getContextConfig());
      setConfig(stored);
      syncDrafts(stored);
    } catch (error) {
      const message = getErrorMessage(error);
      logError("context", `读取上下文配置失败：${message}`);
      notifyError(message);
    } finally {
      setLoading(false);
    }
  });

  const parseDraft = (overrides?: Partial<ContextConfig>) =>
    normalizeContextConfig({
      ...config(),
      budgetTokens: Number(budgetDraft()) || 0,
      maxOutputTokens: Number(outputDraft()) || 0,
      ...overrides,
    });

  const persist = async (next: ContextConfig) => {
    const normalized = normalizeContextConfig(next);
    setConfig(normalized);
    syncDrafts(normalized);
    const seq = ++saveSeq;
    setSaving(true);

    try {
      const saved = normalizeContextConfig(await saveContextConfig(normalized));

      if (seq === saveSeq) {
        setConfig(saved);
        syncDrafts(saved);
      }
    } catch (error) {
      const message = getErrorMessage(error);
      logError("context", `保存上下文配置失败：${message}`);
      notifyError(message);
    } finally {
      if (seq === saveSeq) {
        setSaving(false);
      }
    }
  };

  const commitInputs = () => {
    void persist(parseDraft());
  };

  const selectStrategy = (strategy: TrimStrategy) => {
    void persist(parseDraft({ trimStrategy: strategy }));
  };

  const toggleCache = () => {
    void persist(parseDraft({ promptCache: !config().promptCache }));
  };

  return (
    <div class={settingsStyles.page}>
      <header class={settingsStyles.header}>
        <h2 class={settingsStyles.pageTitle}>上下文与 Token</h2>
        <p class={settingsStyles.pageSubtitle}>控制上下文预算、历史裁剪、输出上限与提示缓存</p>
      </header>

      <Show
        when={!loading()}
        fallback={<div class={cn(settingsStyles.card, settingsStyles.emptyState)}>加载中...</div>}
      >
        <section class={settingsStyles.section}>
          <h3 class={settingsStyles.sectionTitle}>上下文预算</h3>
          <div class={settingsStyles.card}>
            <div class={settingsStyles.cardRow}>
              <div class="flex min-w-0 flex-col gap-1">
                <label for="context-budget" class={settingsStyles.label}>
                  上下文预算（tokens）
                </label>
                <span class={settingsStyles.description}>
                  0 表示按模型窗口自动计算，自动上限 16k tokens
                </span>
              </div>
              <NumberInput
                id="context-budget"
                class="w-32 shrink-0"
                align="right"
                min={0}
                step={1024}
                disabled={saving()}
                value={budgetDraft()}
                onInput={setBudgetDraft}
                onBlur={commitInputs}
              />
            </div>
          </div>
        </section>

        <section class={settingsStyles.section}>
          <h3 class={settingsStyles.sectionTitle}>历史裁剪策略</h3>
          <div class={settingsStyles.card}>
            <div class={settingsStyles.cardRow}>
              <div class="flex min-w-0 flex-col gap-1">
                <span class={settingsStyles.label}>超出预算时的处理方式</span>
                <span class={settingsStyles.description}>
                  {config().trimStrategy === "summary"
                    ? "将较早对话压缩为摘要，保留最近消息"
                    : "直接舍弃较早对话，仅保留最近消息"}
                </span>
              </div>
              <SelectField
                ariaLabel="历史裁剪策略"
                class="w-44 shrink-0"
                value={config().trimStrategy}
                options={STRATEGY_OPTIONS}
                disabled={saving()}
                onChange={(value) => selectStrategy(value as TrimStrategy)}
              />
            </div>
          </div>
        </section>

        <section class={settingsStyles.section}>
          <h3 class={settingsStyles.sectionTitle}>Token 上限</h3>
          <div class={settingsStyles.card}>
            <div class={settingsStyles.cardRow}>
              <div class="flex min-w-0 flex-col gap-1">
                <label for="context-max-output" class={settingsStyles.label}>
                  最大输出 Token
                </label>
                <span class={settingsStyles.description}>
                  0 表示使用模型默认上限，设置后不会超过模型上限
                </span>
              </div>
              <NumberInput
                id="context-max-output"
                class="w-32 shrink-0"
                align="right"
                min={0}
                step={256}
                disabled={saving()}
                value={outputDraft()}
                onInput={setOutputDraft}
                onBlur={commitInputs}
              />
            </div>
          </div>
        </section>

        <section class={settingsStyles.section}>
          <h3 class={settingsStyles.sectionTitle}>提示缓存</h3>
          <div class={settingsStyles.card}>
            <div class={settingsStyles.cardRow}>
              <div class="flex min-w-0 flex-col gap-1">
                <span class={settingsStyles.label}>启用提示缓存</span>
                <span class={settingsStyles.description}>
                  为支持的模型添加缓存断点或会话缓存键，提升重复上下文命中率
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={config().promptCache}
                aria-label="启用提示缓存"
                disabled={saving()}
                class={cn(
                  "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-50",
                  config().promptCache ? "border-primary bg-primary" : "border-border bg-muted",
                )}
                onClick={toggleCache}
              >
                <span
                  class={cn(
                    "inline-block h-3.5 w-3.5 rounded-full bg-card shadow-sm transition-transform",
                    config().promptCache ? "translate-x-[18px]" : "translate-x-[2px]",
                  )}
                />
              </button>
            </div>
          </div>
        </section>
      </Show>
    </div>
  );
};
