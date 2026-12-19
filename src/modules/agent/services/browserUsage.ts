import type { AgentUsage } from "../types/agent.types";

export const emptyUsage = (): AgentUsage => ({
  input: 0,
  output: 0,
  cacheRead: 0,
  cacheWrite: 0,
  reasoning: 0,
  totalTokens: 0,
});

export const mergeUsage = (usage: AgentUsage, patch: Partial<AgentUsage>) => {
  for (const key of [
    "input",
    "output",
    "cacheRead",
    "cacheWrite",
    "reasoning",
    "totalTokens",
  ] as const) {
    const value = patch[key];

    if (typeof value === "number" && value > usage[key]) {
      usage[key] = value;
    }
  }
};

export const applyChatUsage = (usage: AgentUsage, raw: unknown) => {
  const value = raw as Record<string, unknown> | null;

  if (!value || typeof value !== "object") {
    return;
  }

  const prompt = Number(value.prompt_tokens ?? 0) || 0;
  const completion = Number(value.completion_tokens ?? 0) || 0;
  const cached =
    Math.max(
      Number((value.prompt_tokens_details as Record<string, unknown> | undefined)?.cached_tokens) || 0,
      Number(value.prompt_cache_hit_tokens ?? 0) || 0,
    );
  const cacheMiss = Number(value.prompt_cache_miss_tokens ?? 0) || 0;
  const reasoning =
    Number(
      (value.completion_tokens_details as Record<string, unknown> | undefined)?.reasoning_tokens,
    ) || 0;

  mergeUsage(usage, {
    input: cacheMiss > 0 ? cacheMiss : Math.max(prompt - cached, 0),
    output: completion,
    cacheRead: cached,
    reasoning,
  });
};

export const applyResponsesUsage = (usage: AgentUsage, raw: unknown) => {
  const value = raw as Record<string, unknown> | null;

  if (!value || typeof value !== "object") {
    return;
  }

  const input = Number(value.input_tokens ?? 0) || 0;
  const output = Number(value.output_tokens ?? 0) || 0;
  const cached =
    Number((value.input_tokens_details as Record<string, unknown> | undefined)?.cached_tokens) ||
    0;
  const reasoning =
    Number(
      (value.output_tokens_details as Record<string, unknown> | undefined)?.reasoning_tokens,
    ) || 0;

  mergeUsage(usage, {
    input: Math.max(input - cached, 0),
    output,
    cacheRead: cached,
    reasoning,
  });
};

export const applyAnthropicUsage = (usage: AgentUsage, raw: unknown) => {
  const value = raw as Record<string, unknown> | null;

  if (!value || typeof value !== "object") {
    return;
  }

  mergeUsage(usage, {
    input: Number(value.input_tokens ?? 0) || 0,
    output: Number(value.output_tokens ?? 0) || 0,
    cacheRead: Number(value.cache_read_input_tokens ?? 0) || 0,
    cacheWrite: Number(value.cache_creation_input_tokens ?? 0) || 0,
  });
};
