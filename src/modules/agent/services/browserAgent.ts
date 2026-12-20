import { listProviders } from "@/modules/providers/services/providerService";
import {
  buildContextWindow,
  resolveOutputTokens,
} from "@/modules/context/utils/contextWindow";
import { readStoredContextConfig } from "@/modules/context/services/contextService";
import type {
  AgentMessage,
  AgentStep,
  AgentStreamHandlers,
  SendMessageRequest,
  SendMessageResult,
} from "../types/agent.types";
import {
  createBrowserSession,
  deleteBrowserSession,
  exportBrowserSession,
  getBrowserSession,
  importBrowserSession,
  listBrowserSessions,
  readBrowserSession,
  renameBrowserSession,
  saveBrowserSession,
  searchBrowserSessions,
  setBrowserSessionArchived,
  undoBrowserSessionTurn,
} from "./browserSessions";
import { streamBrowserChat } from "./browserStream";

const TITLE_LIMIT = 40;

const controllers = new Map<string, AbortController>();

const titleOf = (text: string) => {
  const line = text.trim().split("\n")[0]?.trim() ?? "";
  return line.slice(0, TITLE_LIMIT);
};

const sendBrowserMessage = async (
  request: SendMessageRequest,
  handlers: AgentStreamHandlers,
): Promise<SendMessageResult> => {
  const text = request.text.trim();

  if (!text) {
    return { message: null, error: "消息不能为空" };
  }

  const session = readBrowserSession(request.sessionId);

  if (!session) {
    return { message: null, error: `未找到会话：${request.sessionId}` };
  }

  const providers = await listProviders();
  const provider = providers.find((item) => item.id === request.providerId);
  const model = provider?.models.find((item) => item.id === request.modelId);

  if (!provider || !model) {
    return { message: null, error: "未找到可用的模型配置" };
  }

  const sentAt = Date.now();
  session.messages.push({ role: "user", text, startedAt: sentAt });

  if (!session.title) {
    session.title = titleOf(text);
  }

  session.lastConfig = {
    providerId: request.providerId,
    modelId: request.modelId,
    thinkingLevel: request.thinkingLevel,
  };
  session.updatedAt = sentAt;
  saveBrowserSession(session);

  const config = readStoredContextConfig();
  const context = buildContextWindow(
    session.messages,
    model.contextWindow ?? 0,
    model.maxOutputTokens ?? 0,
    config,
  );
  const controller = new AbortController();
  controllers.set(request.sessionId, controller);

  const startedAt = Date.now();
  let firstTextAt: number | null = null;
  const result = await streamBrowserChat({
    provider,
    model,
    thinkingLevel: request.thinkingLevel,
    messages: context.messages,
    limits: {
      maxOutputTokens: resolveOutputTokens(model.maxOutputTokens ?? 0, config),
      promptCache: config.promptCache,
    },
    cacheKey: session.id,
    signal: controller.signal,
    onThinking: handlers.onThinking,
    onDelta: (delta) => {
      if (firstTextAt === null) {
        firstTextAt = Date.now();
      }

      handlers.onDelta(delta);
    },
  });

  controllers.delete(request.sessionId);
  const finishedAt = Date.now();
  const thinkingMs = firstTextAt !== null ? firstTextAt - startedAt : finishedAt - startedAt;
  const hasContent = Boolean(result.text.trim() || result.thinking);
  let assistantMessage: AgentMessage | null = null;
  const steps: AgentStep[] = result.thinking
    ? [
        {
          id: "think-1",
          kind: "think",
          title: "思考",
          detail: result.thinking,
          status: result.stopped ? "aborted" : result.error ? "error" : "done",
          startedAt,
          durationMs: thinkingMs,
        },
      ]
    : [];

  if (hasContent || (!result.error && !result.stopped)) {
    assistantMessage = {
      role: "assistant",
      text: result.text.trim(),
      steps: steps.length > 0 ? steps : null,
      usage: result.usage,
      startedAt,
      finishedAt,
      durationMs: finishedAt - startedAt,
      thinkingMs,
      model: model.id,
      stopped: result.stopped,
      context: context.info,
      trace: [
        {
          id: "model-1",
          kind: "model",
          name: `${provider.name} / ${model.displayName || model.id}`,
          status: result.stopped ? "aborted" : result.error ? "error" : "done",
          startedAt,
          durationMs: finishedAt - startedAt,
        },
      ],
    };

    const latest = readBrowserSession(request.sessionId);
    const target = latest ?? session;

    if (latest) {
      target.messages = session.messages;
      target.title = session.title;
      target.updatedAt = finishedAt;
      target.messages.push(assistantMessage);
      saveBrowserSession(target);
    }
  }

  return { message: assistantMessage, error: result.error ?? null };
};

export const createBrowserAgentSession = () => createBrowserSession();

export const listBrowserAgentSessions = () => listBrowserSessions();

export const searchBrowserAgentSessions = (keyword: string) => searchBrowserSessions(keyword);

export const getBrowserAgentSession = (id: string) => getBrowserSession(id);

export const deleteBrowserAgentSession = (id: string) => {
  controllers.get(id)?.abort();
  controllers.delete(id);
  deleteBrowserSession(id);
};

export const renameBrowserAgentSession = (id: string, title: string) =>
  renameBrowserSession(id, title);

export const setBrowserAgentSessionArchived = (id: string, archived: boolean) =>
  setBrowserSessionArchived(id, archived);

export const exportBrowserAgentSession = (id: string) => exportBrowserSession(id);

export const importBrowserAgentSession = (payload: string) => importBrowserSession(payload);

export const undoBrowserAgentSessionTurn = (id: string, index: number) =>
  undoBrowserSessionTurn(id, index);

export const stopBrowserAgentSession = (id: string) => {
  controllers.get(id)?.abort();
};

export const sendBrowserAgentMessage = (
  request: SendMessageRequest,
  handlers: AgentStreamHandlers,
) => sendBrowserMessage(request, handlers);
