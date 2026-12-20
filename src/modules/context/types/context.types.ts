export type TrimStrategy = "summary" | "recent";

export type ContextConfig = {
  budgetTokens: number;
  trimStrategy: TrimStrategy;
  maxOutputTokens: number;
  promptCache: boolean;
};
