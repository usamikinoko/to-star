export type ThemeMode = "light" | "dark" | "system";
export type CostCurrency = "USD" | "CNY";

export type UiPreferences = {
  showUsageFooter: boolean;
  showContextMeter: boolean;
  enterToSend: boolean;
};

export type AppearanceConfig = {
  theme: ThemeMode;
};

export type ObservabilityConfig = {
  inputPerMillion: number;
  outputPerMillion: number;
  cacheReadPerMillion: number;
  cacheWritePerMillion: number;
  currency: CostCurrency;
};
