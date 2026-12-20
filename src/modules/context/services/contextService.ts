import { invokeBackend } from "@/shared/lib/backend";
import type { ContextConfig, TrimStrategy } from "../types/context.types";

const STORAGE_KEY = "to-star.context-config";

export const DEFAULT_CONTEXT_CONFIG: ContextConfig = {
  budgetTokens: 0,
  trimStrategy: "summary",
  maxOutputTokens: 0,
  promptCache: true,
};

const clampNumber = (value: unknown, min: number, max: number) => {
  const number = typeof value === "number" ? value : Number(value);

  if (!Number.isFinite(number) || number <= 0) {
    return 0;
  }

  return Math.min(Math.max(Math.round(number), min), max);
};

export const normalizeContextConfig = (input: Partial<ContextConfig>): ContextConfig => {
  const trimStrategy: TrimStrategy = input.trimStrategy === "recent" ? "recent" : "summary";

  return {
    budgetTokens: clampNumber(input.budgetTokens, 1024, 1_000_000),
    trimStrategy,
    maxOutputTokens: clampNumber(input.maxOutputTokens, 64, 131_072),
    promptCache: input.promptCache !== false,
  };
};

const readFallback = (): ContextConfig => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<ContextConfig>) : null;
    return normalizeContextConfig(parsed ?? DEFAULT_CONTEXT_CONFIG);
  } catch {
    return { ...DEFAULT_CONTEXT_CONFIG };
  }
};

export const readStoredContextConfig = () => readFallback();

export const getContextConfig = () =>
  invokeBackend<ContextConfig>("get_context_config", undefined, async () => readFallback());

export const saveContextConfig = (config: ContextConfig) => {
  const normalized = normalizeContextConfig(config);

  return invokeBackend<ContextConfig>(
    "save_context_config",
    { config: normalized },
    async () => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
      return normalized;
    },
  );
};
