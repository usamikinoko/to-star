import {
  DEFAULT_CONTEXT_WINDOW_K,
  DEFAULT_MAX_OUTPUT_TOKENS_K,
  getDefaultBaseUrl,
} from "../config/providerOptions";
import { getThinkingLevelsForModel } from "./modelCapabilities";
import type {
  ModelConfig,
  ModelRowErrors,
  ProviderConfig,
  ProviderFormDraft,
  ProviderFormErrors,
  ProviderInput,
  ProviderModelFormItem,
} from "../types/provider.types";

export const PROVIDER_ID_PATTERN = /^[a-z]+(?:-[a-z]+)*$/;

export const isProviderIdValid = (value: string) =>
  value.length > 0 && value.length <= 64 && PROVIDER_ID_PATTERN.test(value);

export const isHttpUrl = (value: string) => {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
};

export const isPositiveInteger = (value: string) => /^[1-9]\d*$/.test(value.trim());

export const kValueToTokens = (value: string) => {
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric > 0 ? Math.round(numeric * 1024) : 0;
};

export const tokensToKValue = (tokens: number) =>
  tokens % 1024 === 0 ? String(tokens / 1024) : String(Number((tokens / 1024).toFixed(2)));

export const createModelRowKey = () =>
  globalThis.crypto?.randomUUID?.() ?? `model-${Date.now()}-${Math.random().toString(16).slice(2)}`;

export const createEmptyModelRow = (): ProviderModelFormItem => ({
  key: createModelRowKey(),
  id: "",
  displayName: "",
  contextWindowK: DEFAULT_CONTEXT_WINDOW_K,
  maxOutputTokensK: DEFAULT_MAX_OUTPUT_TOKENS_K,
});

export const createEmptyProviderDraft = (): ProviderFormDraft => ({
  id: "",
  name: "",
  protocol: "openai-chat-completions",
  baseUrl: getDefaultBaseUrl("openai-chat-completions"),
  apiKey: "",
  models: [],
});

export const providerToDraft = (provider: ProviderConfig): ProviderFormDraft => ({
  id: provider.id,
  name: provider.name,
  protocol: provider.protocol,
  baseUrl: provider.baseUrl,
  apiKey: provider.apiKey,
  models: provider.models.map((model) => ({
    key: createModelRowKey(),
    id: model.id,
    displayName: model.displayName,
    contextWindowK: tokensToKValue(model.contextWindow),
    maxOutputTokensK: tokensToKValue(model.maxOutputTokens),
  })),
});

export const createEmptyErrors = (): ProviderFormErrors => ({
  modelRows: {},
});

export const validateProviderForm = (
  draft: ProviderFormDraft,
  existingIds: string[],
): ProviderFormErrors => {
  const errors: ProviderFormErrors = { modelRows: {} };
  const id = draft.id.trim();

  if (!id) {
    errors.providerId = "请输入 Provider ID";
  } else if (!isProviderIdValid(id)) {
    errors.providerId = "仅支持小写字母，使用单个短横杠连接";
  } else if (existingIds.includes(id)) {
    errors.providerId = "Provider ID 已存在";
  }

  if (!draft.name.trim()) {
    errors.name = "请输入提供商名称";
  }

  const baseUrl = draft.baseUrl.trim();

  if (!baseUrl) {
    errors.baseUrl = "请输入 API 地址";
  } else if (!isHttpUrl(baseUrl)) {
    errors.baseUrl = "请输入有效的 http(s) 地址";
  }

  const seenModelIds = new Set<string>();

  for (const row of draft.models) {
    const rowErrors: ModelRowErrors = {};
    const modelId = row.id.trim();

    if (!modelId) {
      rowErrors.id = "请输入模型 ID";
    } else if (seenModelIds.has(modelId)) {
      rowErrors.id = "模型 ID 重复";
    } else {
      seenModelIds.add(modelId);
    }

    if (!row.displayName.trim()) {
      rowErrors.displayName = "请输入显示名称";
    }

    const contextValid = isPositiveInteger(row.contextWindowK);
    const outputValid = isPositiveInteger(row.maxOutputTokensK);

    if (!contextValid) {
      rowErrors.contextWindow = "请输入正整数";
    }

    if (!outputValid) {
      rowErrors.maxOutputTokens = "请输入正整数";
    } else if (contextValid) {
      const contextWindow = kValueToTokens(row.contextWindowK);
      const maxOutputTokens = kValueToTokens(row.maxOutputTokensK);

      if (maxOutputTokens > contextWindow) {
        rowErrors.maxOutputTokens = "不能大于上下文窗口";
      }
    }

    if (Object.keys(rowErrors).length > 0) {
      errors.modelRows[row.key] = rowErrors;
    }
  }

  return errors;
};

export const hasFormErrors = (errors: ProviderFormErrors) =>
  Boolean(errors.providerId || errors.name || errors.baseUrl || errors.models) ||
  Object.keys(errors.modelRows).length > 0;

export const draftToProviderInput = (draft: ProviderFormDraft): ProviderInput => ({
  id: draft.id.trim(),
  name: draft.name.trim(),
  protocol: draft.protocol,
  baseUrl: draft.baseUrl.trim().replace(/\/+$/, ""),
  apiKey: draft.apiKey.trim(),
  models: draft.models.map<ModelConfig>((row) => {
    const id = row.id.trim();

    return {
      id,
      displayName: row.displayName.trim(),
      contextWindow: kValueToTokens(row.contextWindowK),
      maxOutputTokens: kValueToTokens(row.maxOutputTokensK),
      thinkingLevels: getThinkingLevelsForModel(draft.protocol, id),
    };
  }),
});
