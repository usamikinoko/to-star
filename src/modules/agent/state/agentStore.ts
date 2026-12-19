import { createSignal } from "solid-js";
import { getErrorMessage } from "@/shared/lib/backend";
import { logError, logInfo, logWarn } from "@/modules/logging/services/logger";
import { notifyError } from "@/modules/message/state/messageStore";
import * as agentApi from "../services/agentApi";
import type {
  AgentMessage,
  AgentSession,
  AgentSessionSummary,
  AgentStep,
  SendPromptConfig,
} from "../types/agent.types";

export type LiveSegment = {
  text: string;
  steps: AgentStep[];
};

export type LiveTurn = {
  segments: LiveSegment[];
  startedAt: number;
};

const [sessions, setSessions] = createSignal<AgentSessionSummary[]>([]);
const [activeId, setActiveId] = createSignal<string | null>(null);
const [session, setSession] = createSignal<AgentSession | null>(null);
const [loading, setLoading] = createSignal(false);
const [liveMap, setLiveMap] = createSignal<Record<string, LiveTurn>>({});
const [failures, setFailures] = createSignal<Record<string, string | null>>({});
let openSeq = 0;

const titleOf = (text: string) => text.trim().split("\n")[0]?.trim().slice(0, 40) ?? "";

const patchLive = (id: string, updater: (current: LiveTurn) => LiveTurn) => {
  setLiveMap((previous) => {
    const current = previous[id];

    if (!current) {
      return previous;
    }

    return { ...previous, [id]: updater(current) };
  });
};

const clearLive = (id: string) => {
  setLiveMap((previous) => {
    if (!(id in previous)) {
      return previous;
    }

    const next = { ...previous };
    delete next[id];
    return next;
  });
};

const toStep = (patch: Partial<AgentStep> & Pick<AgentStep, "id" | "kind">) => ({
  title: patch.kind === "tool" ? patch.title || "工具调用" : "思考",
  detail: patch.detail ?? "",
  status: patch.status ?? "running",
  startedAt: patch.startedAt ?? Date.now(),
  ...patch,
}) as AgentStep;

const updateCurrentSegment = (
  current: LiveTurn,
  updater: (segment: LiveSegment) => LiveSegment,
): LiveTurn => {
  const segments: LiveSegment[] =
    current.segments.length > 0 ? [...current.segments] : [{ text: "", steps: [] }];
  const index = segments.length - 1;
  segments[index] = updater(segments[index]);
  return { ...current, segments };
};

let liveSeq = 0;

const liveThinkStep = (): AgentStep => {
  liveSeq += 1;
  return {
    id: `live-think-${liveSeq}`,
    kind: "think",
    title: "思考",
    detail: "",
    status: "running",
    startedAt: Date.now(),
  };
};

const refreshSessions = async () => {
  try {
    const list = await agentApi.listSessions();
    setSessions(list);
    return list;
  } catch (error) {
    logWarn("agent", `读取会话列表失败：${getErrorMessage(error)}`);
    return sessions();
  }
};

const openSession = async (id: string) => {
  const seq = ++openSeq;
  setActiveId(id);
  setSession(null);
  setLoading(true);

  try {
    const loaded = await agentApi.getSession(id);

    if (seq === openSeq) {
      setSession(loaded);
      setFailures((previous) => ({ ...previous, [id]: null }));
      logInfo("agent", `打开会话：${id}`);
    }
  } catch (error) {
    if (seq === openSeq) {
      setSession(null);
    }

    throw error;
  } finally {
    if (seq === openSeq) {
      setLoading(false);
    }
  }
};

const createSession = async () => {
  const summary = await agentApi.createSession();
  logInfo("agent", `新建会话：${summary.id}`);
  await refreshSessions();
  return summary;
};

const sendPrompt = async (text: string, config: SendPromptConfig, targetId?: string) => {
  const id = targetId ?? activeId();
  const body = text.trim();

  if (!id || !body || liveMap()[id]) {
    return;
  }

  const title = titleOf(body);
  const startedAt = Date.now();
  setLiveMap((previous) => ({ ...previous, [id]: { segments: [], startedAt } }));
  setFailures((previous) => ({ ...previous, [id]: null }));
  setSessions((previous) =>
    previous.map((item) =>
      item.id === id
        ? { ...item, title: item.title || title, updatedAt: startedAt }
        : item,
    ),
  );
  setSession((previous) =>
    previous && previous.id === id
      ? {
          ...previous,
          title: previous.title || title,
          updatedAt: startedAt,
          messages: [...previous.messages, { role: "user", text: body, startedAt }],
        }
      : previous,
  );
  logInfo("agent", `发送消息：session=${id} provider=${config.providerId} model=${config.modelId}`);

  try {
    const result = await agentApi.sendMessage(
      { sessionId: id, text: body, ...config },
      {
        onSegmentStart: () =>
          patchLive(id, (current) => ({
            ...current,
            segments: [...current.segments, { text: "", steps: [] }],
          })),
        onStep: (step) =>
          patchLive(id, (current) =>
            updateCurrentSegment(current, (segment) => {
              const key = step.agent?.id ?? null;
              const closed = segment.steps.map((item) =>
                item.kind === "think" &&
                item.status === "running" &&
                (item.agent?.id ?? null) === key
                  ? { ...item, status: "done" as const, durationMs: Date.now() - item.startedAt }
                  : item,
              );
              const index = closed.findIndex((item) => item.id === step.id);

              if (index < 0) {
                return { ...segment, steps: [...closed, toStep(step)] };
              }

              const steps = [...closed];
              steps[index] = toStep(step);
              return { ...segment, steps };
            }),
          ),
        onThinkDelta: (step, delta) =>
          patchLive(id, (current) =>
            updateCurrentSegment(current, (segment) => {
              const steps = [...segment.steps];
              const index = steps.findIndex((item) => item.id === step.id);

              if (index >= 0) {
                steps[index] = {
                  ...steps[index],
                  ...toStep(step),
                  detail: steps[index].detail + delta,
                };
                return { ...segment, steps };
              }

              steps.push({ ...toStep(step), detail: delta });
              return { ...segment, steps };
            }),
          ),
        onThinking: (delta) =>
          patchLive(id, (current) =>
            updateCurrentSegment(current, (segment) => {
              const steps = [...segment.steps];
              const last = steps[steps.length - 1];
              const base =
                last?.kind === "think" && last.status === "running" && !last.agent
                  ? last
                  : liveThinkStep();
              const next = { ...base, detail: base.detail + delta };

              if (base === last) {
                steps[steps.length - 1] = next;
              } else {
                steps.push(next);
              }

              return { ...segment, steps };
            }),
          ),
        onDelta: (delta) =>
          patchLive(id, (current) =>
            updateCurrentSegment(current, (segment) => {
              const steps = segment.steps.map((step) =>
                !step.agent && step.kind === "think" && step.status === "running"
                  ? { ...step, status: "done" as const, durationMs: Date.now() - step.startedAt }
                  : step,
              );
              return { ...segment, text: segment.text + delta, steps };
            }),
          ),
      },
    );
    clearLive(id);

    if (result.error) {
      setFailures((previous) => ({ ...previous, [id]: result.error }));
      logError("agent", `生成失败：session=${id} ${result.error}`);
      notifyError(result.error);
    }

    if (result.message) {
      const assistant: AgentMessage = result.message;
      setSession((previous) =>
        previous && previous.id === id
          ? {
              ...previous,
              updatedAt: assistant.finishedAt ?? Date.now(),
              messages: [...previous.messages, assistant],
            }
          : previous,
      );

      if (assistant.stopped) {
        logInfo("agent", `已停止生成：session=${id}`);
      } else if (!result.error) {
        logInfo("agent", `回复完成：session=${id}`);
      }
    }

    await refreshSessions();

    if (activeId() === id && session()?.id === id && (result.message || result.error)) {
      try {
        const loaded = await agentApi.getSession(id);

        if (activeId() === id) {
          setSession(loaded);
        }
      } catch {
        return;
      }
    }
  } catch (error) {
    clearLive(id);
    const message = getErrorMessage(error);
    setFailures((previous) => ({ ...previous, [id]: message }));
    logError("agent", `发送失败：session=${id} ${message}`);
    notifyError(message);
  } finally {
    clearLive(id);
  }
};

const stopSession = async (id: string) => {
  try {
    await agentApi.stopGeneration(id);
    logInfo("agent", `停止生成：session=${id}`);
  } catch (error) {
    logWarn("agent", `停止生成失败：${getErrorMessage(error)}`);
  }
};

const deleteSession = async (id: string) => {
  if (liveMap()[id]) {
    await stopSession(id);
  }

  await agentApi.deleteSession(id);
  logInfo("agent", `删除会话：${id}`);
  setSessions((previous) => previous.filter((item) => item.id !== id));

  if (activeId() === id) {
    setActiveId(null);
    setSession(null);
  }

  return sessions();
};

const revealSession = async (id: string) => {
  await agentApi.revealSession(id);
  logInfo("agent", `打开会话目录：${id}`);
};

const renameSession = async (id: string, title: string) => {
  const saved = await agentApi.renameSession(id, title);
  setSessions((previous) =>
    previous.map((item) => (item.id === id ? saved : item)),
  );
  setSession((previous) =>
    previous && previous.id === id ? { ...previous, title: saved.title } : previous,
  );
  logInfo("agent", `重命名会话：${id}`);
  return saved;
};

const undoTurn = async (id: string, index: number) => {
  const updated = await agentApi.undoSessionTurn(id, index);
  setSession((previous) => (previous && previous.id === id ? updated : previous));
  await refreshSessions();
  logInfo("agent", `撤销本轮对话：session=${id} index=${index}`);
  return updated;
};

export const agentStore = {
  sessions,
  activeId,
  session,
  loading,
  live: liveMap,
  failures,
  refreshSessions,
  openSession,
  createSession,
  sendPrompt,
  stopSession,
  deleteSession,
  revealSession,
  renameSession,
  undoTurn,
  isSending: (id: string | null | undefined) => Boolean(id && liveMap()[id]),
};
