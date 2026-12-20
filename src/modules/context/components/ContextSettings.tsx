import { createSignal, onMount, Show } from "solid-js";
import { logError } from "@/modules/logging/services/logger";
import { notifyError } from "@/modules/message/state/messageStore";
import { getErrorMessage } from "@/shared/lib/backend";
import { cn } from "@/shared/lib/utils";
import { ChevronDownIcon } from "@/shared/ui/icons/AppIcons";
import {
  DEFAULT_CONTEXT_CONFIG,
  getContextConfig,
  normalizeContextConfig,
  saveContextConfig,
} from "../services/contextService";
import type { ContextConfig, TrimStrategy } from "../types/context.types";

const selectClass =
  "h-9 w-full appearance-none rounded-[4px] border border-border bg-card px-3 pr-8 text-sm text-foreground outline-none transition-colors focus:border-ring focus:ring-2 focus:ring-ring/15 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground";

const inputClass =
  "h-9 w-32 shrink-0 rounded-[4px] border border-border bg-card px-3 text-right text-sm tabular-nums text-foreground outline-none transition-colors focus:border-ring focus:ring-2 focus:ring-ring/15 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground";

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
    <div class="flex w-full flex-col gap-5">
      <header class="flex flex-col">
        <h2 class="text-[18px] font-bold leading-7 text-foreground">上下文与 Token</h2>
        <p class="mt-0.5 text-sm text-muted-foreground">
          控制上下文预算、历史裁剪、输出上限与提示缓存
        </p>
      </header>

      <Show
        when={!loading()}
        fallback={
          <div class="flex h-16 items-center justify-center rounded-[4px] border border-border bg-card text-sm text-muted-foreground shadow-soft">
            加载中...
          </div>
        }
      >
        <section class="flex flex-col">
          <h3 class="mb-2 text-sm font-semibold leading-5 text-foreground">上下文预算</h3>
          <div class="rounded-[4px] border border-border bg-card px-3.5 py-3 shadow-soft">
            <div class="flex items-center justify-between gap-4">
              <div class="flex min-w-0 flex-col gap-0.5">
                <label for="context-budget" class="text-sm font-medium text-foreground">
                  上下文预算（tokens）
                </label>
                <span class="text-sm text-muted-foreground">
                  0 表示按模型窗口自动计算，自动上限 16k tokens
                </span>
              </div>
              <input
                id="context-budget"
                type="number"
                min="0"
                step="1024"
                disabled={saving()}
                value={budgetDraft()}
                onInput={(event) => setBudgetDraft(event.currentTarget.value)}
                onBlur={commitInputs}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.currentTarget.blur();
                  }
                }}
                class={inputClass}
              />
            </div>
          </div>
        </section>

        <section class="flex flex-col">
          <h3 class="mb-2 text-sm font-semibold leading-5 text-foreground">历史裁剪策略</h3>
          <div class="rounded-[4px] border border-border bg-card px-3.5 py-3 shadow-soft">
            <div class="flex items-center justify-between gap-4">
              <div class="flex min-w-0 flex-col gap-0.5">
                <span class="text-sm font-medium text-foreground">超出预算时的处理方式</span>
                <span class="text-sm text-muted-foreground">
                  {config().trimStrategy === "summary"
                    ? "将较早对话压缩为摘要，保留最近消息"
                    : "直接舍弃较早对话，仅保留最近消息"}
                </span>
              </div>
              <div class="relative w-44 shrink-0">
                <select
                  aria-label="历史裁剪策略"
                  value={config().trimStrategy}
                  disabled={saving()}
                  onChange={(event) =>
                    selectStrategy(event.currentTarget.value as TrimStrategy)
                  }
                  class={selectClass}
                >
                  <option value="summary">摘要压缩</option>
                  <option value="recent">仅保留最近</option>
                </select>
                <ChevronDownIcon class="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              </div>
            </div>
          </div>
        </section>

        <section class="flex flex-col">
          <h3 class="mb-2 text-sm font-semibold leading-5 text-foreground">Token 上限</h3>
          <div class="rounded-[4px] border border-border bg-card px-3.5 py-3 shadow-soft">
            <div class="flex items-center justify-between gap-4">
              <div class="flex min-w-0 flex-col gap-0.5">
                <label for="context-max-output" class="text-sm font-medium text-foreground">
                  最大输出 Token
                </label>
                <span class="text-sm text-muted-foreground">
                  0 表示使用模型默认上限，设置后不会超过模型上限
                </span>
              </div>
              <input
                id="context-max-output"
                type="number"
                min="0"
                step="256"
                disabled={saving()}
                value={outputDraft()}
                onInput={(event) => setOutputDraft(event.currentTarget.value)}
                onBlur={commitInputs}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.currentTarget.blur();
                  }
                }}
                class={inputClass}
              />
            </div>
          </div>
        </section>

        <section class="flex flex-col">
          <h3 class="mb-2 text-sm font-semibold leading-5 text-foreground">提示缓存</h3>
          <div class="flex items-center justify-between gap-4 rounded-[4px] border border-border bg-card px-3.5 py-3 shadow-soft">
            <div class="flex min-w-0 flex-col gap-0.5">
              <span class="text-sm font-medium text-foreground">启用提示缓存</span>
              <span class="text-sm text-muted-foreground">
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
        </section>
      </Show>
    </div>
  );
};
