import { invokeBackend } from "@/shared/lib/backend";
import type { MultiAgentConfig, SubAgentModelMode } from "../types/multiAgent.types";

const STORAGE_KEY = "to-star.multi-agent";

export const DEFAULT_MULTI_AGENT_CONFIG: MultiAgentConfig = {
  enabled: true,
  subAgentModel: "follow",
  subAgentProviderId: null,
  subAgentModelId: null,
  subAgentThinkingLevel: null,
};

const cleanOptional = (value: unknown) => {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  return trimmed ? trimmed : null;
};

export const normalizeMultiAgentConfig = (input: Partial<MultiAgentConfig>): MultiAgentConfig => {
  const mode: SubAgentModelMode =
    input.subAgentModel === "custom" ? "custom" : "follow";

  return {
    enabled: input.enabled !== false,
    subAgentModel: mode,
    subAgentProviderId: cleanOptional(input.subAgentProviderId),
    subAgentModelId: cleanOptional(input.subAgentModelId),
    subAgentThinkingLevel: cleanOptional(input.subAgentThinkingLevel),
  };
};

const readFallback = (): MultiAgentConfig => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<MultiAgentConfig>) : null;
    return normalizeMultiAgentConfig(parsed ?? DEFAULT_MULTI_AGENT_CONFIG);
  } catch {
    return { ...DEFAULT_MULTI_AGENT_CONFIG };
  }
};

export const getMultiAgentConfig = () =>
  invokeBackend<MultiAgentConfig>("get_multi_agent_config", undefined, async () => readFallback());

export const saveMultiAgentConfig = (config: MultiAgentConfig) => {
  const normalized = normalizeMultiAgentConfig(config);

  return invokeBackend<MultiAgentConfig>(
    "save_multi_agent_config",
    { config: normalized },
    async () => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
      return normalized;
    },
  );
};
