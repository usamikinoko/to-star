import type { AgentSession, AgentSessionExport, AgentSessionSummary } from "../types/agent.types";

const STORAGE_KEY = "to-star.agent-sessions";
const EXPORT_FORMAT = "to-star.session";
const IMPORT_LIMIT_BYTES = 4 * 1024 * 1024;
const IMPORT_MESSAGE_LIMIT = 5_000;

const readSessions = (): AgentSession[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];

    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed.filter(
      (item): item is AgentSession =>
        typeof item?.id === "string" &&
        typeof item?.title === "string" &&
        typeof item?.updatedAt === "number" &&
        Array.isArray(item?.messages),
    );
  } catch {
    return [];
  }
};

const writeSessions = (sessions: AgentSession[]) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
};

const summaryOf = (session: AgentSession): AgentSessionSummary => ({
  id: session.id,
  title: session.title,
  updatedAt: session.updatedAt,
  workspace: "",
  archived: Boolean(session.archived),
});

const createId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `session-${Date.now()}-${Math.random().toString(16).slice(2)}`;

export const createBrowserSession = (): AgentSessionSummary => {
  const session: AgentSession = {
    id: createId(),
    title: "",
    updatedAt: Date.now(),
    workspace: "",
    archived: false,
    messages: [],
  };

  writeSessions([...readSessions(), session]);
  return summaryOf(session);
};

export const listBrowserSessions = (): AgentSessionSummary[] =>
  readSessions()
    .sort((left, right) => right.updatedAt - left.updatedAt)
    .map(summaryOf);

export const searchBrowserSessions = (keyword: string): AgentSessionSummary[] => {
  const needle = keyword.trim().toLowerCase();

  if (!needle) {
    return listBrowserSessions();
  }

  return readSessions()
    .filter(
      (session) =>
        session.title.toLowerCase().includes(needle) ||
        session.messages.some(
          (message) => message.role === "user" && message.text.toLowerCase().includes(needle),
        ),
    )
    .sort((left, right) => right.updatedAt - left.updatedAt)
    .map(summaryOf);
};

export const readBrowserSession = (id: string): AgentSession | null =>
  readSessions().find((session) => session.id === id) ?? null;

export const getBrowserSession = (id: string): AgentSession => {
  const session = readBrowserSession(id);

  if (!session) {
    throw new Error(`未找到会话：${id}`);
  }

  return session;
};

export const saveBrowserSession = (session: AgentSession) => {
  const sessions = readSessions();
  const index = sessions.findIndex((item) => item.id === session.id);

  if (index < 0) {
    sessions.push(session);
  } else {
    sessions[index] = session;
  }

  writeSessions(sessions);
};

export const deleteBrowserSession = (id: string) => {
  const sessions = readSessions();
  const next = sessions.filter((session) => session.id !== id);

  if (next.length === sessions.length) {
    throw new Error(`未找到会话：${id}`);
  }

  writeSessions(next);
};

export const renameBrowserSession = (id: string, title: string): AgentSessionSummary => {
  const trimmed = title.trim();

  if (!trimmed) {
    throw new Error("会话名称不能为空");
  }

  const sessions = readSessions();
  const session = sessions.find((item) => item.id === id);

  if (!session) {
    throw new Error(`未找到会话：${id}`);
  }

  session.title = trimmed.slice(0, 80);
  writeSessions(sessions);
  return summaryOf(session);
};

export const undoBrowserSessionTurn = (id: string, index: number): AgentSession => {
  const sessions = readSessions();
  const session = sessions.find((item) => item.id === id);

  if (!session) {
    throw new Error(`未找到会话：${id}`);
  }

  const message = session.messages[index];

  if (!message) {
    throw new Error("消息不存在");
  }

  if (message.role !== "user") {
    throw new Error("只能撤销用户消息所在轮次");
  }

  let end = session.messages.length;

  for (let cursor = index + 1; cursor < session.messages.length; cursor += 1) {
    if (session.messages[cursor].role === "user") {
      end = cursor;
      break;
    }
  }

  session.messages.splice(index, end - index);

  if (session.messages.length === 0) {
    session.title = "";
  }

  session.updatedAt = Date.now();
  writeSessions(sessions);
  return session;
};

export const setBrowserSessionArchived = (
  id: string,
  archived: boolean,
): AgentSessionSummary => {
  const sessions = readSessions();
  const session = sessions.find((item) => item.id === id);

  if (!session) {
    throw new Error(`未找到会话：${id}`);
  }

  session.archived = archived;
  writeSessions(sessions);
  return summaryOf(session);
};

const exportFilename = (session: AgentSession) => {
  const stem = Array.from(session.title.trim())
    .filter((ch) => /[\p{L}\p{N}_ -]/u.test(ch))
    .slice(0, 32)
    .join("")
    .trim()
    .replace(/\s+/g, "-");
  return `${stem || "session"}-${session.id}.json`;
};

export const exportBrowserSession = (id: string): AgentSessionExport => {
  const session = getBrowserSession(id);
  const filename = exportFilename(session);
  const content = JSON.stringify(
    {
      format: EXPORT_FORMAT,
      version: 1,
      exportedAt: Date.now(),
      session,
    },
    null,
    2,
  );
  return { filename, path: "", content };
};

type ImportPayload = {
  format?: unknown;
  session?: Partial<AgentSession>;
} & Partial<AgentSession>;

const parseImport = (payload: string): Partial<AgentSession> => {
  if (payload.length > IMPORT_LIMIT_BYTES) {
    throw new Error("导入内容超过 4MB 上限");
  }

  const trimmed = payload.trim();

  if (!trimmed) {
    throw new Error("请选择会话文件或粘贴导出内容");
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error("导入内容不是有效的会话 JSON");
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("导入内容不是有效的会话 JSON");
  }

  const value = parsed as ImportPayload;

  if (value.format !== undefined) {
    if (value.format !== EXPORT_FORMAT) {
      throw new Error("会话导出格式不受支持");
    }

    if (!value.session || typeof value.session !== "object") {
      throw new Error("导入内容不是有效的会话 JSON");
    }

    return value.session;
  }

  return value;
};

export const importBrowserSession = (payload: string): AgentSessionSummary => {
  const imported = parseImport(payload);
  const rawMessages = Array.isArray(imported.messages) ? imported.messages : [];

  if (rawMessages.length > IMPORT_MESSAGE_LIMIT) {
    throw new Error(`会话消息数量超过上限（${IMPORT_MESSAGE_LIMIT} 条）`);
  }

  const messages = rawMessages.filter(
    (message) =>
      message &&
      (message.role === "user" || message.role === "assistant") &&
      typeof message.text === "string",
  );
  const title = typeof imported.title === "string" ? imported.title.trim().slice(0, 80) : "";

  if (messages.length === 0 && !title) {
    throw new Error("会话内容为空");
  }

  const session: AgentSession = {
    id: createId(),
    title: title || "导入的会话",
    updatedAt: Date.now(),
    workspace: "",
    archived: false,
    messages,
    lastConfig: imported.lastConfig ?? null,
  };
  saveBrowserSession(session);
  return summaryOf(session);
};

export const revealBrowserSession = (_id: string): never => {
  throw new Error("当前环境无法打开会话目录");
};
