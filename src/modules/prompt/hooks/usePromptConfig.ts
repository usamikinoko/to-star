import { createMemo, createSignal, onMount } from "solid-js";
import { logInfo, logWarn } from "@/modules/logging/services/logger";
import { listProviders } from "@/modules/providers/services/providerService";
import type { ModelConfig, ProviderConfig } from "@/modules/providers/types/provider.types";
import { getModelThinkingLevels } from "@/modules/providers/utils/modelCapabilities";
import { loadWelcomeSelection, saveWelcomeSelection } from "../services/selectionPersistence";
import type { WelcomeSelection } from "../types/prompt.types";

export const usePromptConfig = () => {
  const [providers, setProviders] = createSignal<ProviderConfig[]>([]);
  const [selectedProviderId, setSelectedProviderId] = createSignal<string | null>(null);
  const [selectedModelId, setSelectedModelId] = createSignal<string | null>(null);
  const [thinkingLevel, setThinkingLevel] = createSignal("Default");

  const selectableProviders = createMemo(() =>
    providers().filter((provider) => provider.models.length > 0),
  );
  const selectedProvider = createMemo(() =>
    selectableProviders().find((provider) => provider.id === selectedProviderId()),
  );
  const selectedModel = createMemo(() =>
    selectedProvider()?.models.find((model) => model.id === selectedModelId()),
  );
  const thinkingOptions = createMemo(() => {
    const provider = selectedProvider();
    const model = selectedModel();
    return provider && model ? getModelThinkingLevels(provider, model) : ["Default"];
  });

  const persistSelection = (
    providerId: string | null,
    modelId: string | null,
    level: string,
  ) => {
    const selection: WelcomeSelection = {
      providerId,
      modelId,
      thinkingLevel: level,
    };
    void saveWelcomeSelection(selection).catch((error) => {
      logWarn("prompt", `保存模型选择失败：${String(error)}`);
    });
  };

  const applySelection = (
    loadedProviders: ProviderConfig[],
    saved: WelcomeSelection | null,
  ) => {
    const available = loadedProviders.filter((provider) => provider.models.length > 0);
    const savedProvider = saved?.providerId
      ? available.find((provider) => provider.id === saved.providerId)
      : undefined;
    const provider = savedProvider ?? available[0];
    const model =
      provider?.models.find((item) => item.id === saved?.modelId) ?? provider?.models[0];

    if (!provider || !model) {
      setSelectedProviderId(null);
      setSelectedModelId(null);
      setThinkingLevel("Default");
      return;
    }

    const levels = getModelThinkingLevels(provider, model);
    const level =
      saved?.thinkingLevel && levels.includes(saved.thinkingLevel)
        ? saved.thinkingLevel
        : (levels[0] ?? "Default");

    setSelectedProviderId(provider.id);
    setSelectedModelId(model.id);
    setThinkingLevel(level);
  };

  onMount(async () => {
    try {
      const loadedProviders = await listProviders();
      setProviders(loadedProviders);

      let saved: WelcomeSelection | null = null;

      try {
        saved = await loadWelcomeSelection();
      } catch {
        saved = null;
      }

      applySelection(loadedProviders, saved);
      logInfo("prompt", `加载模型配置：${loadedProviders.length} 个提供商`);
    } catch (error) {
      logWarn("prompt", `加载提供商失败：${String(error)}`);
      setProviders([]);
    }
  });

  const selectModel = (provider: ProviderConfig, model: ModelConfig) => {
    const nextLevel = getModelThinkingLevels(provider, model)[0] ?? "Default";
    setSelectedProviderId(provider.id);
    setSelectedModelId(model.id);
    setThinkingLevel(nextLevel);
    persistSelection(provider.id, model.id, nextLevel);
    logInfo("prompt", `切换模型：${provider.name} / ${model.displayName}`);
  };

  const selectThinking = (level: string) => {
    setThinkingLevel(level);
    const provider = selectedProvider();
    const model = selectedModel();

    if (provider && model) {
      persistSelection(provider.id, model.id, level);
      logInfo("prompt", `切换思考强度：${level}`);
    }
  };

  return {
    providers: selectableProviders,
    selectedProvider,
    selectedModel,
    thinkingLevel,
    thinkingOptions,
    selectModel,
    selectThinking,
  };
};

export type PromptConfigController = ReturnType<typeof usePromptConfig>;
