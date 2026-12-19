import { createMemo, createSignal, For, onMount, Show } from "solid-js";
import { cn } from "@/shared/lib/utils";
import { logError } from "@/modules/logging/services/logger";
import { notifyError } from "@/modules/message/state/messageStore";
import { listProviders } from "@/modules/providers/services/providerService";
import type { ProviderConfig } from "@/modules/providers/types/provider.types";
import { getModelThinkingLevels } from "@/modules/providers/utils/modelCapabilities";
import { getErrorMessage } from "@/shared/lib/backend";
import { ChevronDownIcon } from "@/shared/ui/icons/AppIcons";
import {
  DEFAULT_MULTI_AGENT_CONFIG,
  getMultiAgentConfig,
  normalizeMultiAgentConfig,
  saveMultiAgentConfig,
} from "../services/multiAgentService";
import type { MultiAgentConfig, SubAgentModelMode } from "../types/multiAgent.types";

const selectClass =
  "h-9 w-full appearance-none rounded-[4px] border border-border bg-card px-3 pr-8 text-sm text-foreground outline-none transition-colors focus:border-ring focus:ring-2 focus:ring-ring/15 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground";

const labelClass = "text-sm font-medium leading-5 text-foreground";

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
    <div class="flex w-full flex-col gap-5">
      <header class="flex flex-col">
        <h2 class="text-[18px] font-bold leading-7 text-foreground">Multi-Agent</h2>
        <p class="mt-0.5 text-sm text-muted-foreground">配置主 Agent 与子 Agent 的协作模型</p>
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
          <h3 class="mb-2 text-sm font-semibold leading-5 text-foreground">任务编排</h3>
          <div class="flex items-center justify-between gap-4 rounded-[4px] border border-border bg-card px-3.5 py-3 shadow-soft">
            <div class="flex min-w-0 flex-col gap-0.5">
              <span class="text-sm font-medium text-foreground">启用多 Agent 编排</span>
              <span class="text-sm text-muted-foreground">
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
        </section>

        <section class="flex flex-col">
          <h3 class="mb-2 text-sm font-semibold leading-5 text-foreground">模型分配</h3>
          <div class="overflow-hidden rounded-[4px] border border-border bg-card shadow-soft">
            <div class="flex flex-col gap-0.5 border-b border-border px-3.5 py-3">
              <span class="text-sm font-medium text-foreground">主 Agent</span>
              <span class="text-sm text-muted-foreground">
                始终使用输入框中选中的模型与思考强度
              </span>
            </div>
            <div class="flex flex-col gap-3 px-3.5 py-3">
              <label class="flex flex-col gap-1.5">
                <span class={labelClass}>子 Agent 模型</span>
                <div class="relative">
                  <select
                    value={config().subAgentModel}
                    disabled={saving()}
                    onChange={(event) =>
                      selectMode(event.currentTarget.value as SubAgentModelMode)
                    }
                    class={selectClass}
                  >
                    <option value="follow">跟随主 Agent</option>
                    <option value="custom" disabled={providers().length === 0}>
                      自定义模型
                    </option>
                  </select>
                  <ChevronDownIcon class="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                </div>
              </label>

              <Show
                when={config().subAgentModel === "custom"}
                fallback={
                  <p class="text-sm leading-5 text-muted-foreground">
                    子 Agent 默认使用与主 Agent 相同的模型和思考强度
                  </p>
                }
              >
                <div class="grid grid-cols-2 gap-4">
                  <label class="flex min-w-0 flex-col gap-1.5">
                    <span class={labelClass}>提供商</span>
                    <div class="relative">
                      <select
                        value={selectedProvider()?.id ?? ""}
                        disabled={saving() || providers().length === 0}
                        onChange={(event) => selectProvider(event.currentTarget.value)}
                        class={selectClass}
                      >
                        <For each={providers()}>
                          {(provider) => <option value={provider.id}>{provider.name}</option>}
                        </For>
                      </select>
                      <ChevronDownIcon class="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    </div>
                  </label>
                  <label class="flex min-w-0 flex-col gap-1.5">
                    <span class={labelClass}>模型</span>
                    <div class="relative">
                      <select
                        value={selectedModel()?.id ?? ""}
                        disabled={saving() || !selectedProvider()}
                        onChange={(event) => selectModel(event.currentTarget.value)}
                        class={selectClass}
                      >
                        <For each={selectedProvider()?.models ?? []}>
                          {(model) => (
                            <option value={model.id}>{model.displayName || model.id}</option>
                          )}
                        </For>
                      </select>
                      <ChevronDownIcon class="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    </div>
                  </label>
                  <label class="col-span-2 flex min-w-0 flex-col gap-1.5">
                    <span class={labelClass}>思考强度</span>
                    <div class="relative">
                      <select
                        value={config().subAgentThinkingLevel ?? "Default"}
                        disabled={saving() || !selectedModel()}
                        onChange={(event) => selectThinking(event.currentTarget.value)}
                        class={selectClass}
                      >
                        <For each={thinkingOptions()}>
                          {(level) => <option value={level}>{level}</option>}
                        </For>
                      </select>
                      <ChevronDownIcon class="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    </div>
                  </label>
                </div>
                <Show when={providers().length === 0}>
                  <p class="text-sm text-muted-foreground">暂无可用模型提供商</p>
                </Show>
              </Show>
            </div>
          </div>
        </section>
      </Show>
    </div>
  );
};
