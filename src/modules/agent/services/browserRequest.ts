import type { ModelConfig, ProviderConfig } from "@/modules/providers/types/provider.types";
import { getModelThinkingLevels } from "@/modules/providers/utils/modelCapabilities";
import { AGENT_SYSTEM_PROMPT } from "../config/systemPrompt";

export type BrowserChatMessage = {
  role: "user" | "assistant";
  content: string;
};

const endpoints: Record<ProviderConfig["protocol"], string> = {
  "openai-chat-completions": "chat/completions",
  "openai-response": "responses",
  "anthropic-messages": "messages",
};

const buildHeaders = (protocol: ProviderConfig["protocol"], apiKey: string) => {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const key = apiKey.trim();

  if (protocol === "anthropic-messages") {
    headers["anthropic-version"] = "2023-06-01";
    if (key) {
      headers["x-api-key"] = key;
    }
  } else if (key) {
    headers.Authorization = `Bearer ${key}`;
  }

  return headers;
};

const buildBody = (
  provider: ProviderConfig,
  model: ModelConfig,
  thinkingLevel: string,
  messages: BrowserChatMessage[],
  limits: { maxOutputTokens: number; promptCache: boolean },
  cacheKey: string,
) => {
  const level = thinkingLevel.toLowerCase();
  const supportsThinking =
    thinkingLevel !== "Default" && getModelThinkingLevels(provider, model).length > 1;
  const maxOutput = limits.maxOutputTokens;

  if (provider.protocol === "openai-chat-completions") {
    const body: Record<string, unknown> = {
      model: model.id,
      messages: [
        { role: "system", content: AGENT_SYSTEM_PROMPT },
        ...messages.map((message) => ({ role: message.role, content: message.content })),
      ],
      stream: true,
      stream_options: { include_usage: true },
    };

    if (maxOutput > 0) {
      body.max_tokens = maxOutput;
    }

    if (supportsThinking) {
      body.reasoning_effort = level;
    }

    return body;
  }

  if (provider.protocol === "openai-response") {
    const body: Record<string, unknown> = {
      model: model.id,
      instructions: AGENT_SYSTEM_PROMPT,
      input: messages.map((message) => ({ role: message.role, content: message.content })),
      stream: true,
    };

    if (maxOutput > 0) {
      body.max_output_tokens = maxOutput;
    }

    if (limits.promptCache && cacheKey) {
      body.prompt_cache_key = cacheKey;
    }

    if (supportsThinking) {
      body.reasoning = { effort: level, summary: "auto" };
    }

    return body;
  }

  const modelMax = model.maxOutputTokens > 0 ? model.maxOutputTokens : 4096;
  const maxTokens = Math.max(maxOutput > 0 ? maxOutput : modelMax, 64);
  const body: Record<string, unknown> = {
    model: model.id,
    system: limits.promptCache
      ? [
          {
            type: "text",
            text: AGENT_SYSTEM_PROMPT,
            cache_control: { type: "ephemeral" },
          },
        ]
      : AGENT_SYSTEM_PROMPT,
    messages: messages.map((message) => ({ role: message.role, content: message.content })),
    stream: true,
    max_tokens: maxTokens,
  };

  if (supportsThinking && maxTokens > 1024) {
    const requested = level === "high" ? 8192 : level === "medium" ? 4096 : 1024;
    const budget = Math.min(Math.max(requested, 1024), maxTokens - 1);
    body.thinking = { type: "enabled", budget_tokens: budget };
  }

  return body;
};

const parseHttpError = (status: number, raw: string) => {
  let message = raw.trim().slice(0, 300);

  try {
    const parsed = JSON.parse(raw);
    message = parsed?.error?.message ?? parsed?.message ?? message;
  } catch {
    return `请求失败（${status}）：${message || "请求失败"}`;
  }

  return `请求失败（${status}）：${message || "请求失败"}`;
};

export const openBrowserStream = async (
  provider: ProviderConfig,
  model: ModelConfig,
  thinkingLevel: string,
  messages: BrowserChatMessage[],
  limits: { maxOutputTokens: number; promptCache: boolean },
  cacheKey: string,
  signal: AbortSignal,
) => {
  const base = provider.baseUrl.trim().replace(/\/+$/, "");
  const response = await fetch(`${base}/${endpoints[provider.protocol]}`, {
    method: "POST",
    headers: buildHeaders(provider.protocol, provider.apiKey),
    body: JSON.stringify(buildBody(provider, model, thinkingLevel, messages, limits, cacheKey)),
    signal,
  });

  if (!response.ok) {
    throw new Error(parseHttpError(response.status, await response.text().catch(() => "")));
  }

  return response;
};
