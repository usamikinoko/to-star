import type { ApiProtocol, ModelConfig, ProviderConfig } from "../types/provider.types";

const defaultLevels = () => ["Default"];

const reasoningLevels = (minimal = false) =>
  minimal
    ? ["Default", "Minimal", "Low", "Medium", "High"]
    : ["Default", "Low", "Medium", "High"];

export const getThinkingLevelsForModel = (protocol: ApiProtocol, modelId: string): string[] => {
  const id = modelId.trim().toLowerCase();

  if (!id) {
    return defaultLevels();
  }

  if (protocol === "anthropic-messages") {
    const reasoning =
      id.includes("claude-3-7") ||
      id.includes("claude-4") ||
      id.includes("claude-opus-4") ||
      id.includes("claude-sonnet-4") ||
      id.includes("claude-haiku-4");

    return reasoning ? reasoningLevels() : defaultLevels();
  }

  if (id.startsWith("gpt-5")) {
    return reasoningLevels(true);
  }

  const reasoning =
    id.startsWith("o1") ||
    id.startsWith("o3") ||
    id.startsWith("o4") ||
    id.includes("codex") ||
    id.includes("reasoning") ||
    id.includes("deepseek") ||
    id.includes("gemini-2.5") ||
    id.includes("gemini-3");

  return reasoning ? reasoningLevels() : defaultLevels();
};

export const getModelThinkingLevels = (provider: ProviderConfig, model: ModelConfig) =>
  model.thinkingLevels?.length
    ? model.thinkingLevels
    : getThinkingLevelsForModel(provider.protocol, model.id);

export const withModelThinkingLevels = (provider: ProviderConfig): ProviderConfig => ({
  ...provider,
  models: provider.models.map((model) => ({
    ...model,
    thinkingLevels: getThinkingLevelsForModel(provider.protocol, model.id),
  })),
});
