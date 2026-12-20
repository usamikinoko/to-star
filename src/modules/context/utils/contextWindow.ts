import type {
  AgentContextInfo,
  AgentMessage,
} from "@/modules/agent/types/agent.types";
import type { ContextConfig } from "../types/context.types";

export type ContextChatMessage = {
  role: "user" | "assistant";
  content: string;
};

export type ContextWindowResult = {
  messages: ContextChatMessage[];
  info: AgentContextInfo;
};

const SUMMARY_PREFIX = "[较早对话的摘要]";
const MIN_RECENT = 8;
const AUTO_BUDGET_TOKENS = 16_000;
const MIN_BUDGET_TOKENS = 1024;
const MAX_BUDGET_TOKENS = 1_000_000;
const MESSAGE_OVERHEAD_TOKENS = 6;
const SUMMARY_LIMIT_TOKENS = 600;
const LINE_LIMIT_CHARS = 140;

export const estimateTokens = (text: string) => {
  let ascii = 0;
  let wide = 0;

  for (const ch of text) {
    if (ch.charCodeAt(0) < 128) {
      ascii += 1;
    } else {
      wide += 1;
    }
  }

  return Math.ceil(ascii / 4) + wide;
};

export const resolveOutputTokens = (modelOutput: number, config: ContextConfig) => {
  if (config.maxOutputTokens <= 0) {
    return modelOutput;
  }

  if (modelOutput <= 0) {
    return config.maxOutputTokens;
  }

  return Math.min(config.maxOutputTokens, modelOutput);
};

export const resolveBudgetTokens = (
  modelContext: number,
  modelOutput: number,
  config: ContextConfig,
) => {
  if (config.budgetTokens > 0) {
    return Math.min(Math.max(config.budgetTokens, MIN_BUDGET_TOKENS), MAX_BUDGET_TOKENS);
  }

  const output = resolveOutputTokens(modelOutput, config);
  const reserve = Math.max(output, 2048) + 512;
  const auto =
    modelContext > 0 ? Math.max(modelContext - reserve, 0) : AUTO_BUDGET_TOKENS;

  return Math.min(Math.max(auto, 2048), AUTO_BUDGET_TOKENS);
};

const truncateChars = (text: string, limit: number) =>
  text.length > limit ? `${text.slice(0, limit)}…` : text;

const compact = (text: string) => text.replace(/\s+/g, " ").trim();

const messageText = (message: AgentMessage) => {
  if (message.role === "assistant" && message.segments && message.segments.length > 0) {
    const text = message.segments
      .map((segment) => segment.text.trim())
      .filter(Boolean)
      .join("\n\n");

    if (text) {
      return text;
    }
  }

  return message.text;
};

const estimateTotal = (messages: ContextChatMessage[]) =>
  messages.reduce(
    (total, message) =>
      total +
      estimateTokens(message.role) +
      estimateTokens(message.content) +
      MESSAGE_OVERHEAD_TOKENS,
    0,
  );

export const buildContextWindow = (
  messages: AgentMessage[],
  modelContext: number,
  modelOutput: number,
  config: ContextConfig,
): ContextWindowResult => {
  const budget = resolveBudgetTokens(modelContext, modelOutput, config);
  const strategy = config.trimStrategy === "recent" ? "recent" : "summary";
  const total = messages.length;
  let split = total <= MIN_RECENT ? 0 : total;

  if (total > MIN_RECENT) {
    let used = 0;

    for (let index = total - 1; index >= 0; index -= 1) {
      const text = messageText(messages[index]);
      const cost = estimateTokens(text) + MESSAGE_OVERHEAD_TOKENS;

      if (used + cost > budget && total - index > MIN_RECENT) {
        split = index + 1;
        break;
      }

      used += cost;
      split = index;
    }
  }

  if (split === 0) {
    const converted: ContextChatMessage[] = messages.map((message) => ({
      role: message.role,
      content: messageText(message),
    }));

    return {
      messages: converted,
      info: {
        budgetTokens: budget,
        estimatedTokens: estimateTotal(converted),
        includedMessages: total,
        trimmedMessages: 0,
        strategy,
      },
    };
  }

  const recent: ContextChatMessage[] = messages.slice(split).map((message) => ({
    role: message.role,
    content: messageText(message),
  }));
  const summaryLines: string[] = [];

  if (strategy === "summary") {
    let summaryUsed = 0;

    for (let index = split - 1; index >= 0; index -= 1) {
      const text = compact(messageText(messages[index]));

      if (!text) {
        continue;
      }

      const role = messages[index].role === "user" ? "用户" : "助手";
      const line = `${role}：${truncateChars(text, LINE_LIMIT_CHARS)}`;
      const cost = estimateTokens(line);

      if (summaryUsed + cost > SUMMARY_LIMIT_TOKENS) {
        break;
      }

      summaryUsed += cost;
      summaryLines.unshift(line);
    }
  }

  const combined =
    summaryLines.length > 0
      ? [
          { role: "user" as const, content: `${SUMMARY_PREFIX}\n${summaryLines.join("\n")}` },
          ...recent,
        ]
      : recent;

  return {
    messages: combined,
    info: {
      budgetTokens: budget,
      estimatedTokens: estimateTotal(combined),
      includedMessages: combined.length,
      trimmedMessages: split,
      strategy,
    },
  };
};
