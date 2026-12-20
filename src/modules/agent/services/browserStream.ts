import type { ModelConfig, ProviderConfig } from "@/modules/providers/types/provider.types";
import type { AgentUsage } from "../types/agent.types";
import { openBrowserStream, type BrowserChatMessage } from "./browserRequest";
import {
  applyAnthropicUsage,
  applyChatUsage,
  applyResponsesUsage,
  emptyUsage,
} from "./browserUsage";

export type { BrowserChatMessage } from "./browserRequest";

export type BrowserStreamParams = {
  provider: ProviderConfig;
  model: ModelConfig;
  thinkingLevel: string;
  messages: BrowserChatMessage[];
  limits: { maxOutputTokens: number; promptCache: boolean };
  cacheKey: string;
  signal: AbortSignal;
  onThinking: (text: string) => void;
  onDelta: (text: string) => void;
};

export type BrowserStreamResult = {
  text: string;
  thinking: string;
  usage: AgentUsage;
  stopped: boolean;
  error?: string;
};

const handleChatDelta = (
  delta: Record<string, unknown> | undefined,
  pushThinking: (value: unknown) => void,
  pushDelta: (value: unknown) => void,
) => {
  if (!delta) {
    return;
  }

  pushThinking(delta.reasoning_content);
  pushThinking(delta.reasoning);
  pushThinking(delta.thinking);

  if (typeof delta.content === "string") {
    pushDelta(delta.content);
  } else if (Array.isArray(delta.content)) {
    for (const part of delta.content) {
      if (part && typeof part === "object" && (part as { type?: string }).type === "text") {
        pushDelta((part as { text?: string }).text);
      }
    }
  }
};

export const streamBrowserChat = async (
  params: BrowserStreamParams,
): Promise<BrowserStreamResult> => {
  const { provider, model, thinkingLevel, messages, limits, cacheKey, signal, onThinking, onDelta } =
    params;
  let text = "";
  let thinking = "";
  const usage = emptyUsage();
  let stopped = false;

  const pushThinking = (value: unknown) => {
    if (typeof value !== "string" || !value) {
      return;
    }

    thinking += value;
    onThinking(value);
  };

  const pushDelta = (value: unknown) => {
    if (typeof value !== "string" || !value) {
      return;
    }

    text += value;
    onDelta(value);
  };

  const handlePayload = (eventName: string, data: string) => {
    if (!data || data === "[DONE]") {
      return;
    }

    let value: Record<string, unknown>;

    try {
      value = JSON.parse(data);
    } catch {
      return;
    }

    const errorValue = value.error as { message?: string } | string | undefined;

    if (errorValue) {
      throw new Error(
        typeof errorValue === "string" ? errorValue : (errorValue.message ?? "请求失败"),
      );
    }

    if (provider.protocol === "openai-chat-completions") {
      if (value.usage) {
        applyChatUsage(usage, value.usage);
      }

      const choice = (value.choices as Array<Record<string, unknown>> | undefined)?.[0];
      handleChatDelta(
        (choice?.delta ?? choice?.message) as Record<string, unknown> | undefined,
        pushThinking,
        pushDelta,
      );
      return;
    }

    if (provider.protocol === "openai-response") {
      const type = typeof value.type === "string" ? value.type : eventName;

      if (type === "response.completed" || type === "response.done") {
        const response = value.response as Record<string, unknown> | undefined;
        applyResponsesUsage(usage, response?.usage);
        return;
      }

      if (type === "response.failed" || type === "error") {
        const response = value.response as { error?: { message?: string } } | undefined;
        throw new Error(response?.error?.message ?? "模型返回错误");
      }

      if (type.endsWith(".delta")) {
        if (type.includes("reasoning")) {
          pushThinking(value.delta);
        } else if (type.includes("output_text") || type.includes("text")) {
          pushDelta(value.delta);
        }
      }

      return;
    }

    const type = typeof value.type === "string" ? value.type : eventName;

    if (type === "message_start") {
      applyAnthropicUsage(usage, (value.message as Record<string, unknown> | undefined)?.usage);
      return;
    }

    if (type === "message_delta") {
      applyAnthropicUsage(usage, value.usage);
      return;
    }

    if (type === "content_block_start") {
      const block = value.content_block as Record<string, unknown> | undefined;

      if (block?.type === "thinking") {
        pushThinking(block.thinking);
      } else if (block?.type === "text") {
        pushDelta(block.text);
      }

      return;
    }

    if (type === "content_block_delta") {
      const delta = value.delta as Record<string, unknown> | undefined;

      if (delta?.type === "thinking_delta") {
        pushThinking(delta.thinking);
      } else if (delta?.type === "text_delta") {
        pushDelta(delta.text);
      }

      return;
    }

    if (type === "error") {
      const errorValue = value.error as { message?: string } | undefined;
      throw new Error(errorValue?.message ?? "模型返回错误");
    }
  };

  const applyFullResponse = (value: Record<string, unknown>) => {
    if (provider.protocol === "openai-chat-completions") {
      applyChatUsage(usage, value.usage);
      const message = (value.choices as Array<Record<string, unknown>> | undefined)?.[0]
        ?.message as Record<string, unknown> | undefined;
      handleChatDelta(message, pushThinking, pushDelta);
      return;
    }

    if (provider.protocol === "openai-response") {
      applyResponsesUsage(usage, value.usage);
      const output = Array.isArray(value.output) ? value.output : [];

      for (const item of output as Array<Record<string, unknown>>) {
        const parts = Array.isArray(item.content) ? item.content : [];

        for (const part of parts as Array<Record<string, unknown>>) {
          if (item.type === "reasoning") {
            pushThinking(part.text);
          } else if (part.type === "output_text" || part.type === "text") {
            pushDelta(part.text);
          }
        }
      }

      return;
    }

    applyAnthropicUsage(usage, value.usage);
    const parts = Array.isArray(value.content) ? value.content : [];

    for (const part of parts as Array<Record<string, unknown>>) {
      if (part.type === "thinking") {
        pushThinking(part.thinking);
      } else if (part.type === "text") {
        pushDelta(part.text);
      }
    }
  };

  try {
    const response = await openBrowserStream(
      provider,
      model,
      thinkingLevel,
      messages,
      limits,
      cacheKey,
      signal,
    );
    const contentType = response.headers.get("content-type") ?? "";

    if (!response.body || !contentType.includes("text/event-stream")) {
      const raw = await response.text();
      applyFullResponse(JSON.parse(raw));
      return {
        text,
        thinking,
        usage: {
          ...usage,
          totalTokens: usage.input + usage.output + usage.cacheRead + usage.cacheWrite,
        },
        stopped,
      };
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let eventName = "";
    let dataLines: string[] = [];

    const dispatch = () => {
      if (dataLines.length > 0) {
        const data = dataLines.join("\n").trim();
        const currentEvent = eventName;
        dataLines = [];
        eventName = "";
        handlePayload(currentEvent, data);
      } else {
        eventName = "";
      }
    };

    const processLine = (line: string) => {
      if (line === "") {
        dispatch();
      } else if (line.startsWith("event:")) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trimStart());
      }
    };

    while (true) {
      const { done, value } = await reader.read();

      if (done) {
        break;
      }

      buffer += decoder.decode(value, { stream: true });
      let index = buffer.indexOf("\n");

      while (index >= 0) {
        const line = buffer.slice(0, index).replace(/\r$/, "");
        buffer = buffer.slice(index + 1);
        processLine(line);
        index = buffer.indexOf("\n");
      }
    }

    if (buffer) {
      processLine(buffer.replace(/\r$/, ""));
    }

    dispatch();
  } catch (error) {
    if (signal.aborted || (error instanceof DOMException && error.name === "AbortError")) {
      stopped = true;
    } else {
      const message = error instanceof Error ? error.message : String(error);
      return {
        text,
        thinking,
        usage: {
          ...usage,
          totalTokens: usage.input + usage.output + usage.cacheRead + usage.cacheWrite,
        },
        stopped: false,
        error: message,
      };
    }
  }

  return {
    text,
    thinking,
    usage: {
      ...usage,
      totalTokens: usage.input + usage.output + usage.cacheRead + usage.cacheWrite,
    },
    stopped,
  };
};
