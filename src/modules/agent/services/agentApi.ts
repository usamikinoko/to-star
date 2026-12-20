import { isTauriRuntime } from "@/shared/lib/backend";
import type {
  AgentMessage,
  AgentSession,
  AgentSessionSummary,
  AgentStreamEvent,
  AgentStreamHandlers,
  SendMessageRequest,
  SendMessageResult,
} from "../types/agent.types";
import {
  createBrowserAgentSession,
  deleteBrowserAgentSession,
  getBrowserAgentSession,
  listBrowserAgentSessions,
  renameBrowserAgentSession,
  searchBrowserAgentSessions,
  sendBrowserAgentMessage,
  stopBrowserAgentSession,
  undoBrowserAgentSessionTurn,
} from "./browserAgent";
import { revealBrowserSession } from "./browserSessions";

const fallback = async <T>(action: () => T | Promise<T>): Promise<T> => action();

export const createSession = () =>
  isTauriRuntime()
    ? import("@tauri-apps/api/core").then(({ invoke }) =>
        invoke<AgentSessionSummary>("create_session"),
      )
    : fallback(createBrowserAgentSession);

export const listSessions = () =>
  isTauriRuntime()
    ? import("@tauri-apps/api/core").then(({ invoke }) =>
        invoke<AgentSessionSummary[]>("list_sessions"),
      )
    : fallback(listBrowserAgentSessions);

export const searchSessions = (keyword: string) =>
  isTauriRuntime()
    ? import("@tauri-apps/api/core").then(({ invoke }) =>
        invoke<AgentSessionSummary[]>("search_sessions", { keyword }),
      )
    : fallback(() => searchBrowserAgentSessions(keyword));

export const getSession = (id: string) =>
  isTauriRuntime()
    ? import("@tauri-apps/api/core").then(({ invoke }) =>
        invoke<AgentSession>("get_session", { id }),
      )
    : fallback(() => getBrowserAgentSession(id));

export const deleteSession = (id: string) =>
  isTauriRuntime()
    ? import("@tauri-apps/api/core").then(({ invoke }) =>
        invoke<void>("delete_session", { id }),
      )
    : fallback(() => deleteBrowserAgentSession(id));

export const revealSession = (id: string) =>
  isTauriRuntime()
    ? import("@tauri-apps/api/core").then(({ invoke }) =>
        invoke<void>("reveal_session", { id }),
      )
    : fallback(() => revealBrowserSession(id));

export const renameSession = (id: string, title: string) =>
  isTauriRuntime()
    ? import("@tauri-apps/api/core").then(({ invoke }) =>
        invoke<AgentSessionSummary>("rename_session", { id, title }),
      )
    : fallback(() => renameBrowserAgentSession(id, title));

export const undoSessionTurn = (id: string, index: number) =>
  isTauriRuntime()
    ? import("@tauri-apps/api/core").then(({ invoke }) =>
        invoke<AgentSession>("undo_session_turn", { id, index }),
      )
    : fallback(() => undoBrowserAgentSessionTurn(id, index));

export const stopGeneration = (sessionId: string) =>
  isTauriRuntime()
    ? import("@tauri-apps/api/core").then(({ invoke }) =>
        invoke<void>("stop_generation", { sessionId }),
      )
    : fallback(() => stopBrowserAgentSession(sessionId));

export const sendMessage = async (
  request: SendMessageRequest,
  handlers: AgentStreamHandlers,
): Promise<SendMessageResult> => {
  if (!isTauriRuntime()) {
    return sendBrowserAgentMessage(request, handlers);
  }

  const [{ invoke }, { listen }] = await Promise.all([
    import("@tauri-apps/api/core"),
    import("@tauri-apps/api/event"),
  ]);
  const unlisten = await listen<AgentStreamEvent>("agent-event", (event) => {
    const payload = event.payload;

    if (payload.sessionId !== request.sessionId) {
      return;
    }

    if (payload.type === "segment") {
      handlers.onSegmentStart?.();
    } else if (payload.type === "rollback") {
      handlers.onRollback?.({
        segment: payload.segment ?? null,
        segmentCount: payload.segmentCount ?? null,
        removeSteps: payload.removeSteps ?? null,
      });
    } else if (payload.type === "retry") {
      handlers.onRetry?.(payload.text);
    } else if (payload.type === "step" && payload.step) {
      handlers.onStep?.(payload.step);
    } else if (payload.type === "think-delta" && payload.step) {
      handlers.onThinkDelta?.(payload.step, payload.text);
    } else if (payload.type === "thinking") {
      handlers.onThinking(payload.text);
    } else if (payload.type === "delta") {
      handlers.onDelta(payload.text);
    }
  });

  try {
    return await invoke<SendMessageResult>("send_message", { request });
  } finally {
    unlisten();
  }
};

export type BrowserAgentMessage = AgentMessage;
