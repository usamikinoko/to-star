import * as agentApi from "../services/agentApi";
import type { AgentMessage, AgentSession, SendPromptConfig } from "../types/agent.types";

export type AgentRetryAttempt = {
  text: string;
  config: SendPromptConfig;
  marker: number | null;
};

type AgentRetryPlan = {
  attempt: AgentRetryAttempt;
  latest: AgentSession;
  index: number;
};

type AgentRetryHandlers = {
  isCurrent: () => boolean;
  setSession: (session: AgentSession) => void;
  undo: (id: string, index: number) => Promise<unknown>;
  send: (text: string, config: SendPromptConfig, id: string) => Promise<unknown>;
};

const attempts = new Map<string, AgentRetryAttempt>();

export const lastUserIndex = (messages: AgentMessage[]) => {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (messages[index].role === "user") {
      return index;
    }
  }

  return -1;
};

export const regeneratePlan = (session: AgentSession) => {
  if (!session.lastConfig) {
    return null;
  }

  const index = lastUserIndex(session.messages);

  if (index < 0) {
    return null;
  }

  return { index, text: session.messages[index].text, config: session.lastConfig };
};

export const saveRetryAttempt = (
  id: string,
  text: string,
  config: SendPromptConfig,
  message: AgentMessage | null,
) => {
  attempts.set(id, {
    text,
    config,
    marker: message ? (message.finishedAt ?? message.startedAt ?? -1) : null,
  });
};

export const clearRetryAttempt = (id: string) => {
  attempts.delete(id);
};

export const hasRetryAttempt = (id: string) => attempts.has(id);

const markerOf = (message: AgentMessage) => message.finishedAt ?? message.startedAt ?? -1;

const planRetry = async (id: string): Promise<AgentRetryPlan | null> => {
  const attempt = attempts.get(id);

  if (!attempt) {
    return null;
  }

  const latest = await agentApi.getSession(id);
  const lastIndex = latest.messages.length - 1;
  const last = latest.messages[lastIndex];
  let index = -1;

  if (last?.role === "assistant" && attempt.marker !== null && markerOf(last) === attempt.marker) {
    index = lastUserIndex(latest.messages);
  } else if (last?.role === "user" && last.text === attempt.text) {
    index = lastIndex;
  }

  return { attempt, latest, index };
};

export const executeRetry = async (id: string, handlers: AgentRetryHandlers) => {
  const plan = await planRetry(id);

  if (!plan) {
    return false;
  }

  if (handlers.isCurrent()) {
    handlers.setSession(plan.latest);
  }

  if (plan.index >= 0) {
    await handlers.undo(id, plan.index);
  }

  clearRetryAttempt(id);
  await handlers.send(plan.attempt.text, plan.attempt.config, id);
  return true;
};
