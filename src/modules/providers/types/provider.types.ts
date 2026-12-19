export type ApiProtocol =
  | "openai-chat-completions"
  | "openai-response"
  | "anthropic-messages";

export type ModelConfig = {
  id: string;
  displayName: string;
  contextWindow: number;
  maxOutputTokens: number;
  thinkingLevels: string[];
};

export type ProviderConfig = {
  id: string;
  name: string;
  protocol: ApiProtocol;
  baseUrl: string;
  apiKey: string;
  models: ModelConfig[];
  createdAt: number;
  updatedAt: number;
};

export type ProviderInput = {
  id: string;
  name: string;
  protocol: ApiProtocol;
  baseUrl: string;
  apiKey: string;
  models: ModelConfig[];
};

export type RemoteModel = {
  id: string;
  displayName: string;
};

export type FetchModelsInput = {
  protocol: ApiProtocol;
  baseUrl: string;
  apiKey: string;
};

export type TestModelInput = {
  protocol: ApiProtocol;
  baseUrl: string;
  apiKey: string;
  modelId: string;
};

export type TestModelResult = {
  modelId: string;
  latencyMs: number;
};

export type ProviderModelFormItem = {
  key: string;
  id: string;
  displayName: string;
  contextWindowK: string;
  maxOutputTokensK: string;
};

export type ProviderFormDraft = {
  id: string;
  name: string;
  protocol: ApiProtocol;
  baseUrl: string;
  apiKey: string;
  models: ProviderModelFormItem[];
};

export type ModelRowErrors = Partial<
  Record<"id" | "displayName" | "contextWindow" | "maxOutputTokens", string>
>;

export type ProviderFormErrors = {
  providerId?: string;
  name?: string;
  baseUrl?: string;
  models?: string;
  modelRows: Record<string, ModelRowErrors>;
};

export type ModelTestState = {
  status: "idle" | "testing" | "success" | "error";
  message?: string;
};
