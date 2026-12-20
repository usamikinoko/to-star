import type { AgentUsage } from "@/modules/agent/types/agent.types";
import type { CostCurrency, ObservabilityConfig } from "@/modules/preferences/types/preferences.types";

export const calculateCost = (usage: AgentUsage | null | undefined, config: ObservabilityConfig) => {
  if (!usage) {
    return 0;
  }

  const total =
    usage.input * config.inputPerMillion +
    usage.output * config.outputPerMillion +
    usage.cacheRead * config.cacheReadPerMillion +
    usage.cacheWrite * config.cacheWritePerMillion;

  return total / 1_000_000;
};

export const currencySymbol = (currency: CostCurrency) => (currency === "CNY" ? "¥" : "$");

export const formatCost = (value: number, currency: CostCurrency) => {
  const symbol = currencySymbol(currency);

  if (!Number.isFinite(value) || value <= 0) {
    return `${symbol}0`;
  }

  if (value < 0.01) {
    return `${symbol}${value.toFixed(4)}`;
  }

  if (value < 1) {
    return `${symbol}${value.toFixed(3)}`;
  }

  return `${symbol}${value.toFixed(2)}`;
};
