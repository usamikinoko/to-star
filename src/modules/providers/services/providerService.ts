import { invokeBackend } from "@/shared/lib/backend";
import type {
  FetchModelsInput,
  ProviderConfig,
  ProviderInput,
  RemoteModel,
  TestModelInput,
  TestModelResult,
} from "../types/provider.types";
import { withModelThinkingLevels } from "../utils/modelCapabilities";

const STORAGE_KEY = "to-star.providers";

const readFallback = (): ProviderConfig[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.map((provider: ProviderConfig) => withModelThinkingLevels(provider))
      : [];
  } catch {
    return [];
  }
};

const writeFallback = (providers: ProviderConfig[]) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(providers));
};

const normalizeBaseUrl = (baseUrl: string) => baseUrl.trim().replace(/\/+$/, "");

const buildHeaders = (protocol: ProviderInput["protocol"], apiKey: string) => {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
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

const readResponseError = async (response: Response) => {
  const text = await response.text().catch(() => "");
  let message = text.trim().slice(0, 300);

  try {
    const parsed = JSON.parse(text);
    message = parsed?.error?.message ?? parsed?.message ?? message;
  } catch {
    return message || `请求失败（${response.status}）`;
  }

  return message || `请求失败（${response.status}）`;
};

const fetchFallbackModels = async (input: FetchModelsInput): Promise<RemoteModel[]> => {
  const url = `${normalizeBaseUrl(input.baseUrl)}/models`;
  const response = await fetch(url, {
    method: "GET",
    headers: buildHeaders(input.protocol, input.apiKey),
  });

  if (!response.ok) {
    throw new Error(await readResponseError(response));
  }

  const payload = await response.json();
  const items = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.data)
      ? payload.data
      : Array.isArray(payload?.models)
        ? payload.models
        : [];
  const seen = new Set<string>();
  const models: RemoteModel[] = [];

  for (const item of items) {
    const id = typeof item === "string" ? item : item?.id ?? item?.name ?? "";
    const displayName =
      typeof item === "string"
        ? item
        : item?.display_name ?? item?.displayName ?? item?.name ?? id;
    const normalizedId = String(id).trim();

    if (!normalizedId || seen.has(normalizedId)) {
      continue;
    }

    seen.add(normalizedId);
    models.push({ id: normalizedId, displayName: String(displayName || normalizedId).trim() });
  }

  return models.sort((a, b) => a.id.toLowerCase().localeCompare(b.id.toLowerCase()));
};

const testFallbackModel = async (input: TestModelInput): Promise<TestModelResult> => {
  const base = normalizeBaseUrl(input.baseUrl);
  const started = performance.now();
  let url = `${base}/chat/completions`;
  let body: Record<string, unknown> = {
    model: input.modelId,
    messages: [{ role: "user", content: "ping" }],
    max_tokens: 1,
    stream: false,
  };

  if (input.protocol === "openai-response") {
    url = `${base}/responses`;
    body = { model: input.modelId, input: "ping", max_output_tokens: 16 };
  } else if (input.protocol === "anthropic-messages") {
    url = `${base}/messages`;
    body = {
      model: input.modelId,
      max_tokens: 1,
      messages: [{ role: "user", content: "ping" }],
    };
  }

  const response = await fetch(url, {
    method: "POST",
    headers: buildHeaders(input.protocol, input.apiKey),
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(await readResponseError(response));
  }

  return {
    modelId: input.modelId,
    latencyMs: Math.round(performance.now() - started),
  };
};

export const listProviders = () =>
  invokeBackend<ProviderConfig[]>("list_providers", undefined, async () => readFallback());

export const createProvider = (input: ProviderInput) =>
  invokeBackend<ProviderConfig>("create_provider", { input }, async () => {
    const providers = readFallback();

    if (providers.some((provider) => provider.id === input.id)) {
      throw new Error(`Provider ID 已存在：${input.id}`);
    }

    const now = Date.now();
    const provider = withModelThinkingLevels({
      ...input,
      createdAt: now,
      updatedAt: now,
    });
    writeFallback([...providers, provider]);
    return provider;
  });

export const updateProvider = (id: string, input: ProviderInput) =>
  invokeBackend<ProviderConfig>("update_provider", { id, input }, async () => {
    const providers = readFallback();
    const index = providers.findIndex((provider) => provider.id === id);

    if (index < 0) {
      throw new Error(`未找到提供商：${id}`);
    }

    const updated = withModelThinkingLevels({
      ...input,
      createdAt: providers[index].createdAt,
      updatedAt: Date.now(),
    });
    const next = [...providers];
    next[index] = updated;
    writeFallback(next);
    return updated;
  });

export const deleteProvider = (id: string) =>
  invokeBackend<void>("delete_provider", { id }, async () => {
    const providers = readFallback();
    const next = providers.filter((provider) => provider.id !== id);

    if (next.length === providers.length) {
      throw new Error(`未找到提供商：${id}`);
    }

    writeFallback(next);
  });

export const fetchAvailableModels = (request: FetchModelsInput) =>
  invokeBackend<RemoteModel[]>("fetch_available_models", { request }, () =>
    fetchFallbackModels(request),
  );

export const testProviderModel = (request: TestModelInput) =>
  invokeBackend<TestModelResult>("test_provider_model", { request }, () =>
    testFallbackModel(request),
  );
