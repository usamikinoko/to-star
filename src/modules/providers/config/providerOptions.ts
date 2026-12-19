import type { ApiProtocol } from "../types/provider.types";

export type ProviderProtocolOption = {
  value: ApiProtocol;
  label: string;
  defaultBaseUrl: string;
};

export const API_PROTOCOL_OPTIONS: ProviderProtocolOption[] = [
  {
    value: "openai-chat-completions",
    label: "OpenAI Chat Completions",
    defaultBaseUrl: "https://api.openai.com/v1",
  },
  {
    value: "openai-response",
    label: "OpenAI Response",
    defaultBaseUrl: "https://api.openai.com/v1",
  },
  {
    value: "anthropic-messages",
    label: "Anthropic Messages",
    defaultBaseUrl: "https://api.anthropic.com/v1",
  },
];

export const DEFAULT_CONTEXT_WINDOW_K = "512";
export const DEFAULT_MAX_OUTPUT_TOKENS_K = "128";

export const getProtocolOption = (protocol: ApiProtocol) =>
  API_PROTOCOL_OPTIONS.find((option) => option.value === protocol) ??
  API_PROTOCOL_OPTIONS[0];

export const getDefaultBaseUrl = (protocol: ApiProtocol) =>
  getProtocolOption(protocol).defaultBaseUrl;
