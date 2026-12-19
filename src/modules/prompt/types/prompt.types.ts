export type WelcomeSelection = {
  providerId: string | null;
  modelId: string | null;
  thinkingLevel: string | null;
};

export type PromptSelection = {
  providerId: string;
  modelId: string;
  thinkingLevel: string;
};
