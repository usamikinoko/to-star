export type AgentToolMeta = {
  name: string;
  label: string;
  args: Record<string, unknown>;
};

export type AgentStep = {
  id: string;
  kind: "think" | "tool";
  title: string;
  detail: string;
  status: "running" | "done" | "aborted" | "error";
  startedAt: number;
  durationMs?: number | null;
  tool?: AgentToolMeta | null;
};

export type AgentUsage = {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  reasoning: number;
  totalTokens: number;
};

export type AgentMessage = {
  role: "user" | "assistant";
  text: string;
  steps?: AgentStep[] | null;
  usage?: AgentUsage | null;
  startedAt?: number | null;
  finishedAt?: number | null;
  durationMs?: number | null;
  thinkingMs?: number | null;
  model?: string | null;
  stopped?: boolean;
};

export type AgentSessionSummary = {
  id: string;
  title: string;
  updatedAt: number;
  workspace: string;
};

export type AgentSession = AgentSessionSummary & {
  messages: AgentMessage[];
};

export type SendPromptConfig = {
  providerId: string;
  modelId: string;
  thinkingLevel: string;
};

export type SendMessageRequest = SendPromptConfig & {
  sessionId: string;
  text: string;
};

export type AgentStreamHandlers = {
  onThinking: (text: string) => void;
  onDelta: (text: string) => void;
  onStep?: (step: AgentStep) => void;
};

export type AgentStreamEvent = {
  type: "delta" | "thinking" | "step";
  sessionId: string;
  text: string;
  step?: AgentStep | null;
};

export type SendMessageResult = {
  message: AgentMessage | null;
  error: string | null;
};
