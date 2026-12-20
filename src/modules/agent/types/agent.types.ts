export type AgentToolMeta = {
  name: string;
  label: string;
  args: Record<string, unknown>;
};

export type AgentStepAgentMeta = {
  id: string;
  name: string;
  role: string;
  task?: string | null;
  model?: string | null;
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
  agent?: AgentStepAgentMeta | null;
  delegationId?: string | null;
};

export type AgentCallTrace = {
  id: string;
  kind: string;
  name: string;
  status: string;
  startedAt: number;
  durationMs: number;
};

export type AgentContextInfo = {
  budgetTokens: number;
  estimatedTokens: number;
  includedMessages: number;
  trimmedMessages: number;
  strategy: string;
};

export type AgentUsage = {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  reasoning: number;
  totalTokens: number;
};

export type AgentSegment = {
  text: string;
  steps: AgentStep[];
};

export type AgentMessage = {
  role: "user" | "assistant";
  text: string;
  steps?: AgentStep[] | null;
  segments?: AgentSegment[] | null;
  usage?: AgentUsage | null;
  startedAt?: number | null;
  finishedAt?: number | null;
  durationMs?: number | null;
  thinkingMs?: number | null;
  model?: string | null;
  stopped?: boolean;
  context?: AgentContextInfo | null;
  trace?: AgentCallTrace[] | null;
};

export type AgentSessionSummary = {
  id: string;
  title: string;
  updatedAt: number;
  workspace: string;
  archived?: boolean;
};

export type AgentSession = AgentSessionSummary & {
  messages: AgentMessage[];
  lastConfig?: SendPromptConfig | null;
};

export type AgentSessionExport = {
  filename: string;
  path: string;
  content: string;
};

export type AgentApprovalRequest = {
  requestId: string;
  sessionId: string;
  toolName: string;
  toolLabel: string;
  reason: string;
  detail: string;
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
  onThinkDelta?: (step: AgentStep, text: string) => void;
  onSegmentStart?: () => void;
  onRollback?: (rollback: AgentRollback) => void;
  onRetry?: (message: string) => void;
};

export type AgentRollback = {
  segment?: AgentSegment | null;
  segmentCount?: number | null;
  removeSteps?: string[] | null;
};

export type AgentStreamEvent = {
  type: "delta" | "thinking" | "step" | "think-delta" | "segment" | "rollback" | "retry";
  sessionId: string;
  text: string;
  step?: AgentStep | null;
  segment?: AgentSegment | null;
  segmentCount?: number | null;
  removeSteps?: string[] | null;
};

export type SendMessageResult = {
  message: AgentMessage | null;
  error: string | null;
};
