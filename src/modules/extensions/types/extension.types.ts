export type ExtensionKind = "skill" | "tool" | "prompt" | "mcp";

export type ExtensionItem = {
  id: string;
  name: string;
  description: string;
  content: string;
  createdAt: number;
  updatedAt: number;
};

export type ExtensionInput = {
  id: string;
  name: string;
  description: string;
  content: string;
};

export const EXTENSION_KINDS: ExtensionKind[] = ["skill", "tool", "prompt", "mcp"];
