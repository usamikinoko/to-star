import { invokeBackend } from "@/shared/lib/backend";
import type {
  AppearanceConfig,
  CostCurrency,
  ObservabilityConfig,
  ThemeMode,
  UiPreferences,
} from "../types/preferences.types";

const UI_KEY = "to-star.ui-preferences";
const APPEARANCE_KEY = "to-star.appearance";
const OBSERVABILITY_KEY = "to-star.observability";

export const DEFAULT_UI_PREFERENCES: UiPreferences = {
  showUsageFooter: true,
  showContextMeter: true,
  enterToSend: true,
};

export const DEFAULT_APPEARANCE_CONFIG: AppearanceConfig = {
  theme: "light",
};

export const DEFAULT_OBSERVABILITY_CONFIG: ObservabilityConfig = {
  inputPerMillion: 0.27,
  outputPerMillion: 1.1,
  cacheReadPerMillion: 0.07,
  cacheWritePerMillion: 0.27,
  currency: "USD",
};

const parseJson = (key: string): unknown => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const normalizeUiPreferences = (input: Partial<UiPreferences> | null): UiPreferences => ({
  showUsageFooter: input?.showUsageFooter !== false,
  showContextMeter: input?.showContextMeter !== false,
  enterToSend: input?.enterToSend !== false,
});

export const normalizeAppearanceConfig = (
  input: Partial<AppearanceConfig> | null,
): AppearanceConfig => {
  const theme: ThemeMode =
    input?.theme === "dark" || input?.theme === "system" ? input.theme : "light";
  return { theme };
};

const clampPrice = (value: unknown, fallback: number) => {
  const number = typeof value === "number" ? value : Number(value);

  if (!Number.isFinite(number) || number < 0) {
    return fallback;
  }

  return Math.min(number, 10_000);
};

export const normalizeObservabilityConfig = (
  input: Partial<ObservabilityConfig> | null,
): ObservabilityConfig => {
  const currency: CostCurrency = input?.currency === "CNY" ? "CNY" : "USD";
  return {
    inputPerMillion: clampPrice(input?.inputPerMillion, DEFAULT_OBSERVABILITY_CONFIG.inputPerMillion),
    outputPerMillion: clampPrice(
      input?.outputPerMillion,
      DEFAULT_OBSERVABILITY_CONFIG.outputPerMillion,
    ),
    cacheReadPerMillion: clampPrice(
      input?.cacheReadPerMillion,
      DEFAULT_OBSERVABILITY_CONFIG.cacheReadPerMillion,
    ),
    cacheWritePerMillion: clampPrice(
      input?.cacheWritePerMillion,
      DEFAULT_OBSERVABILITY_CONFIG.cacheWritePerMillion,
    ),
    currency,
  };
};

export const readStoredUiPreferences = () =>
  normalizeUiPreferences(parseJson(UI_KEY) as Partial<UiPreferences> | null);

export const readStoredAppearance = () =>
  normalizeAppearanceConfig(parseJson(APPEARANCE_KEY) as Partial<AppearanceConfig> | null);

export const readStoredObservability = () =>
  normalizeObservabilityConfig(parseJson(OBSERVABILITY_KEY) as Partial<ObservabilityConfig> | null);

export const getUiPreferences = () =>
  invokeBackend<UiPreferences>("get_ui_preferences", undefined, async () =>
    readStoredUiPreferences(),
  );

export const saveUiPreferences = (config: UiPreferences) => {
  const normalized = normalizeUiPreferences(config);
  return invokeBackend<UiPreferences>("save_ui_preferences", { config: normalized }, async () => {
    localStorage.setItem(UI_KEY, JSON.stringify(normalized));
    return normalized;
  });
};

export const getAppearanceConfig = () =>
  invokeBackend<AppearanceConfig>("get_appearance_config", undefined, async () =>
    readStoredAppearance(),
  );

export const saveAppearanceConfig = (config: AppearanceConfig) => {
  const normalized = normalizeAppearanceConfig(config);
  return invokeBackend<AppearanceConfig>(
    "save_appearance_config",
    { config: normalized },
    async () => {
      localStorage.setItem(APPEARANCE_KEY, JSON.stringify(normalized));
      return normalized;
    },
  );
};

export const getObservabilityConfig = () =>
  invokeBackend<ObservabilityConfig>("get_observability_config", undefined, async () =>
    readStoredObservability(),
  );

export const saveObservabilityConfig = (config: ObservabilityConfig) => {
  const normalized = normalizeObservabilityConfig(config);
  return invokeBackend<ObservabilityConfig>(
    "save_observability_config",
    { config: normalized },
    async () => {
      localStorage.setItem(OBSERVABILITY_KEY, JSON.stringify(normalized));
      return normalized;
    },
  );
};
