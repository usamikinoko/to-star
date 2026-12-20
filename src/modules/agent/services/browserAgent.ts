import { listProviders } from "@/modules/providers/services/providerService";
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
  getBrowserSession,
  listBrowserSessions,
  readBrowserSession,
  renameBrowserSession,
  saveBrowserSession,
  searchBrowserSessions,
  undoBrowserSessionTurn,
} from "./browserSessions";
import { streamBrowserChat, type BrowserChatMessage } from "./browserStream";

const SUMMARY_PREFIX = "[较早对话的摘要]";
const WINDOW_CHARS = 36_000;
const MIN_RECENT = 8;
const SUMMARY_LIMIT = 1_800;
const LINE_LIMIT = 140;
const TITLE_LIMIT = 40;

const controllers = new Map<string, AbortController>();

const roleOf = (message: AgentMessage) => (message.role === "user" ? "用户" : "助手");

const titleOf = (text: string) => {
  const line = text.trim().split("\n")[0]?.trim() ?? "";
  return line.slice(0, TITLE_LIMIT);
};

const windowMessages = (messages: AgentMessage[]): BrowserChatMessage[] => {
  const toChat = (message: AgentMessage): BrowserChatMessage => ({
    role: message.role,
    content: message.text,
  });

  if (messages.length <= MIN_RECENT) {
    return messages.map(toChat);
  }

  let used = 0;
  let split = messages.length;

  for (let index = messages.length - 1; index >= 0; index--) {
    const cost = messages[index].text.length + 40;

    if (used + cost > WINDOW_CHARS && messages.length - index >= MIN_RECENT) {
      split = index + 1;
      break;
    }

    used += cost;
    split = index;
  }

  if (split <= 0) {
    return messages.map(toChat);
  }

  const lines: string[] = [];
  let summaryUsed = 0;

  for (let index = split - 1; index >= 0; index--) {
    const compact = messages[index].text.replace(/\s+/g, " ").trim();

    if (!compact) {
      continue;
    }

    const clipped =
      compact.length > LINE_LIMIT ? `${compact.slice(0, LINE_LIMIT)}…` : compact;
    const line = `${roleOf(messages[index])}：${clipped}`;

    if (summaryUsed + line.length > SUMMARY_LIMIT) {
      break;
    }

    lines.unshift(line);
    summaryUsed += line.length;
  }

  const recent = messages.slice(split).map(toChat);

  if (lines.length === 0) {
    return recent;
  }

  return [{ role: "user", content: `${SUMMARY_PREFIX}\n${lines.join("\n")}` }, ...recent];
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

  const controller = new AbortController();
  controllers.set(request.sessionId, controller);

  const startedAt = Date.now();
  let firstTextAt: number | null = null;
  const result = await streamBrowserChat({
    provider,
    model,
    thinkingLevel: request.thinkingLevel,
    messages: windowMessages(session.messages),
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

export const undoBrowserAgentSessionTurn = (id: string, index: number) =>
  undoBrowserSessionTurn(id, index);

export const stopBrowserAgentSession = (id: string) => {
  controllers.get(id)?.abort();
};

export const sendBrowserAgentMessage = (
  request: SendMessageRequest,
  handlers: AgentStreamHandlers,
) => sendBrowserMessage(request, handlers);
