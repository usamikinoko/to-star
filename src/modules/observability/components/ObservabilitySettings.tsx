import { createSignal, Show } from "solid-js";
import { logError } from "@/modules/logging/services/logger";
import { notifyError, notifyInfo } from "@/modules/message/state/messageStore";
import { getErrorMessage, isTauriRuntime } from "@/shared/lib/backend";
import { Button } from "@/shared/ui/button";
import { NumberInput } from "@/shared/ui/number-input";
import { SelectField } from "@/shared/ui/select";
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
import { settingsStyles } from "@/modules/settings/styles/settingsStyles";
import { exportLogs, triggerLogDownload } from "../services/observabilityService";

const CURRENCY_OPTIONS = [
  { value: "USD", label: "USD ($)" },
  { value: "CNY", label: "CNY (¥)" },
];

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
    <div class={settingsStyles.page}>
      <header class={settingsStyles.header}>
        <h2 class={settingsStyles.pageTitle}>可观测性与成本</h2>
        <p class={settingsStyles.pageSubtitle}>
          配置成本估算单价，记录调用追踪并导出脱敏日志
        </p>
      </header>

      <section class={settingsStyles.section}>
        <h3 class={settingsStyles.sectionTitle}>成本估算</h3>
        <div class={settingsStyles.card}>
          <div class={`${settingsStyles.cardRow} border-b border-border`}>
            <div class="flex min-w-0 flex-col gap-1">
              <span class={settingsStyles.label}>计价货币</span>
              <span class={settingsStyles.description}>用于会话成本与会话合计展示</span>
            </div>
            <SelectField
              ariaLabel="计价货币"
              class="w-36 shrink-0"
              value={observabilityConfig().currency}
              options={CURRENCY_OPTIONS}
              onChange={(value) =>
                void persist(draftConfig({ currency: value as CostCurrency }))
              }
            />
          </div>

          <div class="grid grid-cols-2 gap-4 px-4 py-4">
            <label class={settingsStyles.field}>
              <span class={settingsStyles.label}>输入单价</span>
              <NumberInput
                min={0}
                step={0.01}
                value={ins()}
                onInput={setIns}
                onBlur={commitDrafts}
              />
              <span class={settingsStyles.description}>未缓存输入，每 1M tokens</span>
            </label>
            <label class={settingsStyles.field}>
              <span class={settingsStyles.label}>输出单价</span>
              <NumberInput
                min={0}
                step={0.01}
                value={outs()}
                onInput={setOuts}
                onBlur={commitDrafts}
              />
              <span class={settingsStyles.description}>模型输出，每 1M tokens</span>
            </label>
            <label class={settingsStyles.field}>
              <span class={settingsStyles.label}>缓存读取单价</span>
              <NumberInput
                min={0}
                step={0.01}
                value={cached()}
                onInput={setCached}
                onBlur={commitDrafts}
              />
              <span class={settingsStyles.description}>缓存命中输入，每 1M tokens</span>
            </label>
            <label class={settingsStyles.field}>
              <span class={settingsStyles.label}>缓存写入单价</span>
              <NumberInput
                min={0}
                step={0.01}
                value={cacheW()}
                onInput={setCacheW}
                onBlur={commitDrafts}
              />
              <span class={settingsStyles.description}>缓存写入输入，每 1M tokens</span>
            </label>
          </div>

          <div class="flex items-center justify-between gap-4 border-t border-border px-4 py-3">
            <span class={settingsStyles.description}>
              当前为示例估算单价，可按实际模型价格调整
            </span>
            <Button
              variant="outline"
              class={settingsStyles.button}
              onClick={() => void persist({ ...DEFAULT_OBSERVABILITY_CONFIG })}
            >
              恢复默认
            </Button>
          </div>
        </div>
      </section>

      <section class={settingsStyles.section}>
        <h3 class={settingsStyles.sectionTitle}>调用追踪与日志</h3>
        <div class={settingsStyles.card}>
          <div class="border-b border-border px-4 py-3">
            <div class={settingsStyles.label}>模型调用追踪</div>
            <div class={`${settingsStyles.description} mt-1`}>
              每次模型请求记录状态与耗时，可在会话 Token 卡片与信息看板查看
            </div>
          </div>
          <div class={`${settingsStyles.cardRow} gap-4`}>
            <div class="flex min-w-0 flex-col gap-1">
              <span class={settingsStyles.label}>导出脱敏日志</span>
              <span class={settingsStyles.description}>
                自动脱敏 API Key、Bearer Token 与 api_key 字段后导出日志文件
              </span>
              <Show when={lastExport()}>
                {(path) => (
                  <span class="mt-1 break-all font-mono text-[12px] leading-4 text-muted-foreground">
                    {path()}
                  </span>
                )}
              </Show>
            </div>
            <Button
              variant="outline"
              disabled={exporting()}
              class={`${settingsStyles.button} shrink-0`}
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
