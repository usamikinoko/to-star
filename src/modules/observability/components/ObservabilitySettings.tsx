import { createSignal, Show } from "solid-js";
import { logError } from "@/modules/logging/services/logger";
import { notifyError, notifyInfo } from "@/modules/message/state/messageStore";
import { getErrorMessage, isTauriRuntime } from "@/shared/lib/backend";
import { Button } from "@/shared/ui/button";
import { ChevronDownIcon } from "@/shared/ui/icons/AppIcons";
import {
  observabilityConfig,
  updateObservabilityConfig,
} from "@/modules/preferences/state/preferencesStore";
import {
  normalizeObservabilityConfig,
  DEFAULT_OBSERVABILITY_CONFIG,
} from "@/modules/preferences/services/preferencesService";
import type {
  CostCurrency,
  ObservabilityConfig,
} from "@/modules/preferences/types/preferences.types";
import { exportLogs, triggerLogDownload } from "../services/observabilityService";

const inputClass =
  "h-9 w-full rounded-[4px] border border-border bg-card px-3 text-sm tabular-nums text-foreground outline-none transition-colors focus:border-ring focus:ring-2 focus:ring-ring/15";

const selectClass =
  "h-9 w-full appearance-none rounded-[4px] border border-border bg-card px-3 pr-8 text-sm text-foreground outline-none transition-colors focus:border-ring focus:ring-2 focus:ring-ring/15";

export const ObservabilitySettings = () => {
  const [ins, setIns] = createSignal(String(observabilityConfig().inputPerMillion));
  const [outs, setOuts] = createSignal(String(observabilityConfig().outputPerMillion));
  const [cached, setCached] = createSignal(String(observabilityConfig().cacheReadPerMillion));
  const [cacheW, setCacheW] = createSignal(String(observabilityConfig().cacheWritePerMillion));
  const [exporting, setExporting] = createSignal(false);
  const [lastExport, setLastExport] = createSignal<string | null>(null);

  const syncDrafts = (config: ObservabilityConfig) => {
    setIns(String(config.inputPerMillion));
    setOuts(String(config.outputPerMillion));
    setCached(String(config.cacheReadPerMillion));
    setCacheW(String(config.cacheWritePerMillion));
  };

  const draftConfig = (overrides?: Partial<ObservabilityConfig>) =>
    normalizeObservabilityConfig({
      ...observabilityConfig(),
      inputPerMillion: Number(ins()) || 0,
      outputPerMillion: Number(outs()) || 0,
      cacheReadPerMillion: Number(cached()) || 0,
      cacheWritePerMillion: Number(cacheW()) || 0,
      ...overrides,
    });

  const persist = async (next: ObservabilityConfig) => {
    const normalized = normalizeObservabilityConfig(next);
    syncDrafts(normalized);

    try {
      const saved = await updateObservabilityConfig(normalized);
      syncDrafts(saved);
    } catch (error) {
      const message = getErrorMessage(error);
      logError("observability", `保存成本配置失败：${message}`);
      notifyError(message);
    }
  };

  const commitDrafts = () => {
    void persist(draftConfig());
  };

  const handleExport = async () => {
    if (exporting()) {
      return;
    }

    setExporting(true);

    try {
      const result = await exportLogs();
      triggerLogDownload(result);
      setLastExport(isTauriRuntime() ? result.path : result.filename);
      notifyInfo(`已导出脱敏日志（${result.lineCount} 行）`);
    } catch (error) {
      const message = getErrorMessage(error);
      logError("observability", `导出日志失败：${message}`);
      notifyError(message);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div class="flex w-full flex-col gap-5">
      <header class="flex flex-col">
        <h2 class="text-[18px] font-bold leading-7 text-foreground">可观测性与成本</h2>
        <p class="mt-0.5 text-sm text-muted-foreground">
          配置成本估算单价，记录调用追踪并导出脱敏日志
        </p>
      </header>

      <section class="flex flex-col">
        <h3 class="mb-2 text-sm font-semibold leading-5 text-foreground">成本估算</h3>
        <div class="overflow-hidden rounded-[4px] border border-border bg-card shadow-soft">
          <div class="flex items-center justify-between gap-4 border-b border-border px-3.5 py-3">
            <div class="flex min-w-0 flex-col gap-0.5">
              <span class="text-sm font-medium text-foreground">计价货币</span>
              <span class="text-sm text-muted-foreground">用于会话成本与会话合计展示</span>
            </div>
            <div class="relative w-36 shrink-0">
              <select
                aria-label="计价货币"
                value={observabilityConfig().currency}
                onChange={(event) =>
                  void persist(
                    draftConfig({ currency: event.currentTarget.value as CostCurrency }),
                  )
                }
                class={selectClass}
              >
                <option value="USD">USD ($)</option>
                <option value="CNY">CNY (¥)</option>
              </select>
              <ChevronDownIcon class="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            </div>
          </div>

          <div class="grid grid-cols-2 gap-x-4 gap-y-3 px-3.5 py-3">
            <label class="flex min-w-0 flex-col gap-1.5">
              <span class="text-sm font-medium text-foreground">输入单价</span>
              <input
                type="number"
                min="0"
                step="0.01"
                value={ins()}
                onInput={(event) => setIns(event.currentTarget.value)}
                onBlur={commitDrafts}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.currentTarget.blur();
                  }
                }}
                class={inputClass}
              />
              <span class="text-sm text-muted-foreground">未缓存输入，每 1M tokens</span>
            </label>
            <label class="flex min-w-0 flex-col gap-1.5">
              <span class="text-sm font-medium text-foreground">输出单价</span>
              <input
                type="number"
                min="0"
                step="0.01"
                value={outs()}
                onInput={(event) => setOuts(event.currentTarget.value)}
                onBlur={commitDrafts}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.currentTarget.blur();
                  }
                }}
                class={inputClass}
              />
              <span class="text-sm text-muted-foreground">模型输出，每 1M tokens</span>
            </label>
            <label class="flex min-w-0 flex-col gap-1.5">
              <span class="text-sm font-medium text-foreground">缓存读取单价</span>
              <input
                type="number"
                min="0"
                step="0.01"
                value={cached()}
                onInput={(event) => setCached(event.currentTarget.value)}
                onBlur={commitDrafts}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.currentTarget.blur();
                  }
                }}
                class={inputClass}
              />
              <span class="text-sm text-muted-foreground">缓存命中输入，每 1M tokens</span>
            </label>
            <label class="flex min-w-0 flex-col gap-1.5">
              <span class="text-sm font-medium text-foreground">缓存写入单价</span>
              <input
                type="number"
                min="0"
                step="0.01"
                value={cacheW()}
                onInput={(event) => setCacheW(event.currentTarget.value)}
                onBlur={commitDrafts}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.currentTarget.blur();
                  }
                }}
                class={inputClass}
              />
              <span class="text-sm text-muted-foreground">缓存写入输入，每 1M tokens</span>
            </label>
          </div>

          <div class="flex items-center justify-between gap-3 border-t border-border px-3.5 py-2.5">
            <span class="text-[11px] text-muted-foreground">
              当前为示例估算单价，可按实际模型价格调整
            </span>
            <Button
              variant="outline"
              class="h-7 px-2.5 text-[11px]"
              onClick={() => void persist({ ...DEFAULT_OBSERVABILITY_CONFIG })}
            >
              恢复默认
            </Button>
          </div>
        </div>
      </section>

      <section class="flex flex-col">
        <h3 class="mb-2 text-sm font-semibold leading-5 text-foreground">调用追踪与日志</h3>
        <div class="overflow-hidden rounded-[4px] border border-border bg-card shadow-soft">
          <div class="border-b border-border px-3.5 py-3">
            <div class="text-sm font-medium text-foreground">模型调用追踪</div>
            <div class="mt-0.5 text-sm text-muted-foreground">
              每次模型请求记录状态与耗时，可在会话 Token 卡片与信息看板查看
            </div>
          </div>
          <div class="flex items-center justify-between gap-4 px-3.5 py-3">
            <div class="flex min-w-0 flex-col gap-0.5">
              <span class="text-sm font-medium text-foreground">导出脱敏日志</span>
              <span class="text-sm text-muted-foreground">
                自动脱敏 API Key、Bearer Token 与 api_key 字段后导出日志文件
              </span>
              <Show when={lastExport()}>
                {(path) => (
                  <span class="mt-1 break-all font-mono text-[11px] leading-4 text-muted-foreground">
                    {path()}
                  </span>
                )}
              </Show>
            </div>
            <Button
              variant="outline"
              disabled={exporting()}
              class="h-8 shrink-0 px-3 text-sm"
              onClick={() => void handleExport()}
            >
              {exporting() ? "导出中..." : "导出日志"}
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
};
