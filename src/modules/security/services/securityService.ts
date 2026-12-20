import { invokeBackend } from "@/shared/lib/backend";
import type {
  FileToolMode,
  ShellToolMode,
  ToolPolicy,
  ToolSecurityConfig,
  WorkspaceOverride,
} from "../types/security.types";

const STORAGE_KEY = "to-star.tool-security";

const DEFAULT_DENYLIST = [
  "shutdown",
  "restart-computer",
  "stop-computer",
  "format-volume",
  "clear-disk",
];

export const DEFAULT_TOOL_POLICY: ToolPolicy = {
  fileMode: "write",
  shellMode: "ask",
  confirmDanger: true,
  commandAllowlist: [],
  commandDenylist: DEFAULT_DENYLIST,
};

export const DEFAULT_SECURITY_CONFIG: ToolSecurityConfig = {
  global: { ...DEFAULT_TOOL_POLICY, commandDenylist: [...DEFAULT_DENYLIST] },
  workspaces: {},
};

const cleanLines = (value: unknown) => {
  if (!Array.isArray(value)) {
    return [];
  }

  const items: string[] = [];

  for (const raw of value) {
    if (typeof raw !== "string") {
      continue;
    }

    const trimmed = raw.trim().slice(0, 120);

    if (!trimmed) {
      continue;
    }

    if (!items.some((item) => item.toLowerCase() === trimmed.toLowerCase())) {
      items.push(trimmed);
    }

    if (items.length >= 50) {
      break;
    }
  }

  return items;
};

const normalizeFileMode = (value: unknown): FileToolMode =>
  value === "read" || value === "deny" ? value : "write";

const normalizeShellMode = (value: unknown): ShellToolMode =>
  value === "allow" || value === "deny" ? value : "ask";

export const normalizeWorkspaceOverride = (
  input: Partial<WorkspaceOverride> | null | undefined,
): WorkspaceOverride => ({
  fileMode: normalizeFileMode(input?.fileMode),
  shellMode: normalizeShellMode(input?.shellMode),
  confirmDanger: input?.confirmDanger !== false,
});

export const normalizeToolPolicy = (input: Partial<ToolPolicy> | null | undefined): ToolPolicy => ({
  ...normalizeWorkspaceOverride(input),
  commandAllowlist: cleanLines(input?.commandAllowlist),
  commandDenylist: cleanLines(input?.commandDenylist),
});

export const normalizeSecurityConfig = (
  input: Partial<ToolSecurityConfig> | null | undefined,
): ToolSecurityConfig => {
  const workspaces: Record<string, WorkspaceOverride> = {};
  const raw = input?.workspaces;

  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    for (const [key, value] of Object.entries(raw)) {
      const trimmed = key.trim();

      if (!trimmed) {
        continue;
      }

      workspaces[trimmed] = normalizeWorkspaceOverride(value);
    }
  }

  return {
    global: normalizeToolPolicy(input?.global ?? DEFAULT_TOOL_POLICY),
    workspaces,
  };
};

export const resolveWorkspaceKey = (workspace: string) => workspace.trim() || "__local__";

const readFallback = (): ToolSecurityConfig => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<ToolSecurityConfig>) : null;
    return normalizeSecurityConfig(parsed ?? DEFAULT_SECURITY_CONFIG);
  } catch {
    return {
      global: { ...DEFAULT_TOOL_POLICY, commandDenylist: [...DEFAULT_DENYLIST] },
      workspaces: {},
    };
  }
};

export const getToolSecurityConfig = () =>
  invokeBackend<ToolSecurityConfig>("get_tool_security_config", undefined, async () =>
    readFallback(),
  );

export const saveToolSecurityConfig = (config: ToolSecurityConfig) => {
  const normalized = normalizeSecurityConfig(config);

  return invokeBackend<ToolSecurityConfig>(
    "save_tool_security_config",
    { config: normalized },
    async () => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
      return normalized;
    },
  );
};

export const saveWorkspacePolicy = (workspace: string, policy: WorkspaceOverride | null) => {
  const key = resolveWorkspaceKey(workspace);
  const normalized = policy ? normalizeWorkspaceOverride(policy) : null;

  return invokeBackend<void>(
    "save_workspace_policy",
    { workspace: key, policy: normalized },
    async () => {
      const config = readFallback();

      if (normalized) {
        config.workspaces[key] = normalized;
      } else {
        delete config.workspaces[key];
      }

      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    },
  );
};
