import { isTauriRuntime } from "@/shared/lib/backend";
import type {
  AgentApprovalRequest,
  AgentMessage,
  AgentSession,
  AgentSessionExport,
  AgentSessionSummary,
  AgentStreamEvent,
  AgentStreamHandlers,
  SendMessageRequest,
  SendMessageResult,
} from "../types/agent.types";
import {
  createBrowserAgentSession,
  deleteBrowserAgentSession,
  exportBrowserAgentSession,
  getBrowserAgentSession,
  importBrowserAgentSession,
  listBrowserAgentSessions,
  renameBrowserAgentSession,
  searchBrowserAgentSessions,
  sendBrowserAgentMessage,
  setBrowserAgentSessionArchived,
  stopBrowserAgentSession,
  undoBrowserAgentSessionTurn,
} from "./browserAgent";
import { revealBrowserSession } from "./browserSessions";
import { handleApprovalRequest } from "./approvalService";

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

export const setSessionArchived = (id: string, archived: boolean) =>
  isTauriRuntime()
    ? import("@tauri-apps/api/core").then(({ invoke }) =>
        invoke<AgentSessionSummary>("set_session_archived", { id, archived }),
      )
    : fallback(() => setBrowserAgentSessionArchived(id, archived));

export const exportSession = (id: string) =>
  isTauriRuntime()
    ? import("@tauri-apps/api/core").then(({ invoke }) =>
        invoke<AgentSessionExport>("export_session", { id }),
      )
    : fallback(() => exportBrowserAgentSession(id));

export const importSession = (payload: string) =>
  isTauriRuntime()
    ? import("@tauri-apps/api/core").then(({ invoke }) =>
        invoke<AgentSessionSummary>("import_session", { payload }),
      )
    : fallback(() => importBrowserAgentSession(payload));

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
  const unlistenEvent = await listen<AgentStreamEvent>("agent-event", (event) => {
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
  const unlistenApproval = await listen<AgentApprovalRequest>("agent-approval", (event) => {
    if (event.payload.sessionId !== request.sessionId) {
      return;
    }

    void handleApprovalRequest(event.payload);
  });

  try {
    return await invoke<SendMessageResult>("send_message", { request });
  } finally {
    unlistenEvent();
    unlistenApproval();
  }
};

export type BrowserAgentMessage = AgentMessage;
