import { createMemo, createSignal, onMount, Show } from "solid-js";
import { cn } from "@/shared/lib/utils";
import { logError } from "@/modules/logging/services/logger";
import { notifyError } from "@/modules/message/state/messageStore";
import { listProviders } from "@/modules/providers/services/providerService";
import type { ProviderConfig } from "@/modules/providers/types/provider.types";
import { getModelThinkingLevels } from "@/modules/providers/utils/modelCapabilities";
import { getErrorMessage } from "@/shared/lib/backend";
import { SelectField } from "@/shared/ui/select";
import { settingsStyles } from "@/modules/settings/styles/settingsStyles";
import {
  DEFAULT_MULTI_AGENT_CONFIG,
  getMultiAgentConfig,
  normalizeMultiAgentConfig,
  saveMultiAgentConfig,
} from "../services/multiAgentService";
import type { MultiAgentConfig, SubAgentModelMode } from "../types/multiAgent.types";

const resolveValidConfig = (
  stored: MultiAgentConfig,
  providers: ProviderConfig[],
): MultiAgentConfig => {
  if (stored.subAgentModel !== "custom") {
    return stored;
  }

  const provider =
    providers.find((item) => item.id === stored.subAgentProviderId) ?? providers[0];

  if (!provider) {
    return stored;
  }

  const model =
    provider.models.find((item) => item.id === stored.subAgentModelId) ?? provider.models[0];

  if (!model) {
    return stored;
  }

  const levels = getModelThinkingLevels(provider, model);
  const thinking =
    stored.subAgentThinkingLevel && levels.includes(stored.subAgentThinkingLevel)
      ? stored.subAgentThinkingLevel
      : (levels[0] ?? "Default");

  return {
    ...stored,
    subAgentProviderId: provider.id,
    subAgentModelId: model.id,
    subAgentThinkingLevel: thinking,
  };
};

export const MultiAgentSettings = () => {
  const [providers, setProviders] = createSignal<ProviderConfig[]>([]);
  const [config, setConfig] = createSignal<MultiAgentConfig>({ ...DEFAULT_MULTI_AGENT_CONFIG });
  const [loading, setLoading] = createSignal(true);
  const [saving, setSaving] = createSignal(false);
  let saveSeq = 0;

  onMount(async () => {
    try {
      const [loadedProviders, stored] = await Promise.all([
        listProviders(),
        getMultiAgentConfig(),
      ]);
      const available = loadedProviders.filter((provider) => provider.models.length > 0);
      setProviders(available);
      setConfig(resolveValidConfig(normalizeMultiAgentConfig(stored), available));
    } catch (error) {
      const message = getErrorMessage(error);
      logError("multi-agent", `读取配置失败：${message}`);
      notifyError(message);
    } finally {
      setLoading(false);
    }
  });

  const selectedProvider = createMemo(
    () =>
      providers().find((provider) => provider.id === config().subAgentProviderId) ??
      providers()[0],
  );
  const selectedModel = createMemo(
    () =>
      selectedProvider()?.models.find((model) => model.id === config().subAgentModelId) ??
      selectedProvider()?.models[0],
  );
  const thinkingOptions = createMemo(() => {
    const provider = selectedProvider();
    const model = selectedModel();
    return provider && model ? getModelThinkingLevels(provider, model) : ["Default"];
  });

  const persist = async (next: MultiAgentConfig) => {
    const normalized = normalizeMultiAgentConfig(next);
    setConfig(normalized);
    const seq = ++saveSeq;
    setSaving(true);

    try {
      const saved = await saveMultiAgentConfig(normalized);

      if (seq === saveSeq) {
        setConfig(normalizeMultiAgentConfig(saved));
      }
    } catch (error) {
      const message = getErrorMessage(error);
      logError("multi-agent", `保存配置失败：${message}`);
      notifyError(message);
    } finally {
      if (seq === saveSeq) {
        setSaving(false);
      }
    }
  };

  const toggleEnabled = () => {
    void persist({ ...config(), enabled: !config().enabled });
  };

  const selectMode = (mode: SubAgentModelMode) => {
    if (config().subAgentModel === mode) {
      return;
    }

    if (mode === "follow") {
      void persist({ ...config(), subAgentModel: "follow" });
      return;
    }

    const provider = selectedProvider();
    const model = selectedModel();

    if (!provider || !model) {
      notifyError("请先配置可用的模型提供商");
      return;
    }

    const levels = getModelThinkingLevels(provider, model);
    const current = config().subAgentThinkingLevel;
    const thinking = current && levels.includes(current) ? current : (levels[0] ?? "Default");
    void persist({
      ...config(),
      subAgentModel: "custom",
      subAgentProviderId: provider.id,
      subAgentModelId: model.id,
      subAgentThinkingLevel: thinking,
    });
  };

  const selectProvider = (providerId: string) => {
    const provider = providers().find((item) => item.id === providerId);

    if (!provider || provider.models.length === 0) {
      return;
    }

    const model = provider.models[0];
    const thinking = getModelThinkingLevels(provider, model)[0] ?? "Default";
    void persist({
      ...config(),
      subAgentProviderId: provider.id,
      subAgentModelId: model.id,
      subAgentThinkingLevel: thinking,
    });
  };

  const selectModel = (modelId: string) => {
    const provider = selectedProvider();
    const model = provider?.models.find((item) => item.id === modelId);

    if (!provider || !model) {
      return;
    }

    const thinking = getModelThinkingLevels(provider, model)[0] ?? "Default";
    void persist({
      ...config(),
      subAgentProviderId: provider.id,
      subAgentModelId: model.id,
      subAgentThinkingLevel: thinking,
    });
  };

  const selectThinking = (level: string) => {
    void persist({ ...config(), subAgentThinkingLevel: level });
  };

  return (
    <div class={settingsStyles.page}>
      <header class={settingsStyles.header}>
        <h2 class={settingsStyles.pageTitle}>Multi-Agent</h2>
        <p class={settingsStyles.pageSubtitle}>配置主 Agent 与子 Agent 的协作模型</p>
      </header>

      <Show
        when={!loading()}
        fallback={<div class={cn(settingsStyles.card, settingsStyles.emptyState)}>加载中...</div>}
      >
        <section class={settingsStyles.section}>
          <h3 class={settingsStyles.sectionTitle}>任务编排</h3>
          <div class={settingsStyles.card}>
            <div class={settingsStyles.cardRow}>
              <div class="flex min-w-0 flex-col gap-1">
                <span class={settingsStyles.label}>启用多 Agent 编排</span>
                <span class={settingsStyles.description}>
                  输入框模型作为主 Agent，负责规划并整合子 Agent 的结果
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={config().enabled}
                aria-label="启用多 Agent 编排"
                disabled={saving()}
                class={cn(
                  "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-50",
                  config().enabled ? "border-primary bg-primary" : "border-border bg-muted",
                )}
                onClick={toggleEnabled}
              >
                <span
                  class={cn(
                    "inline-block h-3.5 w-3.5 rounded-full bg-card shadow-sm transition-transform",
                    config().enabled ? "translate-x-[18px]" : "translate-x-[2px]",
                  )}
                />
              </button>
            </div>
          </div>
        </section>

        <section class={settingsStyles.section}>
          <h3 class={settingsStyles.sectionTitle}>模型分配</h3>
          <div class={settingsStyles.card}>
            <div class="flex flex-col gap-1 border-b border-border px-4 py-3">
              <span class={settingsStyles.label}>主 Agent</span>
              <span class={settingsStyles.description}>
                始终使用输入框中选中的模型与思考强度
              </span>
            </div>
            <div class="flex flex-col gap-4 px-4 py-4">
              <label class={settingsStyles.field}>
                <span class={settingsStyles.label}>子 Agent 模型</span>
                <SelectField
                  ariaLabel="子 Agent 模型"
                  value={config().subAgentModel}
                  options={[
                    { value: "follow", label: "跟随主 Agent" },
                    {
                      value: "custom",
                      label: "自定义模型",
                      disabled: providers().length === 0,
                    },
                  ]}
                  disabled={saving()}
                  onChange={(value) => selectMode(value as SubAgentModelMode)}
                />
              </label>

              <Show
                when={config().subAgentModel === "custom"}
                fallback={
                  <p class={settingsStyles.description}>
                    子 Agent 默认使用与主 Agent 相同的模型和思考强度
                  </p>
                }
              >
                <div class="grid grid-cols-2 gap-4">
                  <label class={settingsStyles.field}>
                    <span class={settingsStyles.label}>提供商</span>
                    <SelectField
                      ariaLabel="子 Agent 提供商"
                      value={selectedProvider()?.id ?? ""}
                      options={providers().map((provider) => ({
                        value: provider.id,
                        label: provider.name,
                      }))}
                      disabled={saving() || providers().length === 0}
                      onChange={selectProvider}
                    />
                  </label>
                  <label class={settingsStyles.field}>
                    <span class={settingsStyles.label}>模型</span>
                    <SelectField
                      ariaLabel="子 Agent 模型"
                      value={selectedModel()?.id ?? ""}
                      options={(selectedProvider()?.models ?? []).map((model) => ({
                        value: model.id,
                        label: model.displayName || model.id,
                      }))}
                      disabled={saving() || !selectedProvider()}
                      onChange={selectModel}
                    />
                  </label>
                  <label class={`${settingsStyles.field} col-span-2`}>
                    <span class={settingsStyles.label}>思考强度</span>
                    <SelectField
                      ariaLabel="子 Agent 思考强度"
                      value={config().subAgentThinkingLevel ?? "Default"}
                      options={thinkingOptions().map((level) => ({
                        value: level,
                        label: level,
                      }))}
                      disabled={saving() || !selectedModel()}
                      onChange={selectThinking}
                    />
                  </label>
                </div>
                <Show when={providers().length === 0}>
                  <p class={settingsStyles.description}>暂无可用模型提供商</p>
                </Show>
              </Show>
            </div>
          </div>
        </section>
      </Show>
    </div>
  );
};
