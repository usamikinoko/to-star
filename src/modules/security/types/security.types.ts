export type FileToolMode = "write" | "read" | "deny";
export type ShellToolMode = "ask" | "allow" | "deny";

export type WorkspaceOverride = {
  fileMode: FileToolMode;
  shellMode: ShellToolMode;
  confirmDanger: boolean;
};

export type ToolPolicy = WorkspaceOverride & {
  commandAllowlist: string[];
  commandDenylist: string[];
};

export type ToolSecurityConfig = {
  global: ToolPolicy;
  workspaces: Record<string, WorkspaceOverride>;
};
