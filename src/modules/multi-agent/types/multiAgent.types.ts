export type SubAgentModelMode = "follow" | "custom";

export type MultiAgentConfig = {
  enabled: boolean;
  subAgentModel: SubAgentModelMode;
  subAgentProviderId: string | null;
  subAgentModelId: string | null;
  subAgentThinkingLevel: string | null;
};
