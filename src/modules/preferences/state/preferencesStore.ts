import { createSignal } from "solid-js";
import {
  getAppearanceConfig,
  getObservabilityConfig,
  getUiPreferences,
  readStoredAppearance,
  readStoredObservability,
  readStoredUiPreferences,
  saveAppearanceConfig,
  saveObservabilityConfig,
  saveUiPreferences,
  normalizeAppearanceConfig,
  normalizeObservabilityConfig,
  normalizeUiPreferences,
} from "../services/preferencesService";
import type {
  AppearanceConfig,
  ObservabilityConfig,
  ThemeMode,
  UiPreferences,
} from "../types/preferences.types";

const [uiPreferences, setUiPreferences] = createSignal<UiPreferences>(readStoredUiPreferences());
const [appearanceConfig, setAppearanceConfig] = createSignal<AppearanceConfig>(
  readStoredAppearance(),
);
const [observabilityConfig, setObservabilityConfig] = createSignal<ObservabilityConfig>(
  readStoredObservability(),
);

export { uiPreferences, appearanceConfig, observabilityConfig };

export const applyTheme = (theme: ThemeMode) => {
  if (typeof document === "undefined") {
    return;
  }

  const prefersDark =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches;
  const dark = theme === "dark" || (theme === "system" && prefersDark);
  document.documentElement.classList.toggle("dark", dark);
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
};

export const loadPreferencesStore = async () => {
  const [ui, appearance, observability] = await Promise.all([
    getUiPreferences(),
    getAppearanceConfig(),
    getObservabilityConfig(),
  ]);
  setUiPreferences(normalizeUiPreferences(ui));
  setAppearanceConfig(normalizeAppearanceConfig(appearance));
  setObservabilityConfig(normalizeObservabilityConfig(observability));
};

export const updateUiPreferences = async (next: UiPreferences) => {
  const previous = uiPreferences();
  const normalized = normalizeUiPreferences(next);
  setUiPreferences(normalized);

  try {
    const saved = await saveUiPreferences(normalized);
    setUiPreferences(normalizeUiPreferences(saved));
    return saved;
  } catch (error) {
    setUiPreferences(previous);
    throw error;
  }
};

export const updateAppearanceConfig = async (next: AppearanceConfig) => {
  const previous = appearanceConfig();
  const normalized = normalizeAppearanceConfig(next);
  setAppearanceConfig(normalized);

  try {
    const saved = await saveAppearanceConfig(normalized);
    setAppearanceConfig(normalizeAppearanceConfig(saved));
    return saved;
  } catch (error) {
    setAppearanceConfig(previous);
    throw error;
  }
};

export const updateObservabilityConfig = async (next: ObservabilityConfig) => {
  const previous = observabilityConfig();
  const normalized = normalizeObservabilityConfig(next);
  setObservabilityConfig(normalized);

  try {
    const saved = await saveObservabilityConfig(normalized);
    setObservabilityConfig(normalizeObservabilityConfig(saved));
    return saved;
  } catch (error) {
    setObservabilityConfig(previous);
    throw error;
  }
};
