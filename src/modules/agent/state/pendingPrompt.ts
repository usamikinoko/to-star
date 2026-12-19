import type { SendPromptConfig } from "../types/agent.types";

export type PendingPrompt = {
  text: string;
  config: SendPromptConfig;
};

const pendingPrompts = new Map<string, PendingPrompt>();

export const setPendingPrompt = (sessionId: string, prompt: PendingPrompt) => {
  pendingPrompts.set(sessionId, prompt);
};

export const takePendingPrompt = (sessionId: string) => {
  const prompt = pendingPrompts.get(sessionId) ?? null;
  pendingPrompts.delete(sessionId);
  return prompt;
};
