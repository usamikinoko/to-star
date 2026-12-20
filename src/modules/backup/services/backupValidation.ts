import { normalizeContextConfig } from "@/modules/context/services/contextService";
import { normalizeSecurityConfig } from "@/modules/security/services/securityService";
import {
  normalizeAppearanceConfig,
  normalizeObservabilityConfig,
  normalizeUiPreferences,
} from "@/modules/preferences/services/preferencesService";

export const FORMAT = "to-star.backup";
export const VERSION = 1;
export const MAX_BYTES = 32 * 1024 * 1024;
export const KINDS = ["skill", "tool", "prompt", "mcp"] as const;

export type BrowserBackupBundle = {
  format: string;
  version: number;
  createdAt: number;
  data: Record<string, unknown>;
  sessions: unknown[];
  extensions: Record<string, unknown[]>;
};

export const validSessionId =
 (id: unknown) =>
  typeof id === "string" &&
  id.trim().length > 0 &&
  id.length <= 64 &&
  /^[a-zA-Z0-9-]+$/.test(id);
export const validateBundle = (bundle: BrowserBackupBundle): BrowserBackupBundle => {
  if (bundle.format !== FORMAT) {
    throw new Error("备份格式不受支持");
  }
  if (bundle.version > VERSION) {
    throw new Error(`备份版本过高：${bundle.version}`);
  }
  const data = bundle.data;
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("备份数据无法解析");
  }
  const providers = Array.isArray(data.providers) ? data.providers : [];
  if (providers.length > 100) {
    throw new Error("提供商数量超过备份上限");
  }
  const providerIds = new Set<string>();
  for (const item of providers) {
    const provider = item as Record<string, unknown>;
    const id = typeof provider.id === "string" ? provider.id.trim() : "";
    if (!id || typeof provider.name !== "string" || typeof provider.baseUrl !== "string") {
      throw new Error("提供商配置缺少必要字段");
    }
    if (providerIds.has(id)) {
      throw new Error(`提供商 ID 重复：${id}`);
    }
    providerIds.add(id);
  }
  if (bundle.sessions.length > 1_000) {
    throw new Error("会话数量超过备份上限");
  }
  const sessionIds = new Set<string>();

  for (const item of bundle.sessions) {
    const session = item as Record<string, unknown>;
    const id = session?.id;

    if (!validSessionId(id)) {
      throw new Error("会话 ID 无效");
    }

    if (sessionIds.has(id as string)) {
      throw new Error(`会话 ID 重复：${id}`);
    }

    sessionIds.add(id as string);
    const messages = Array.isArray(session.messages) ? session.messages : [];

    if (messages.length > 5_000) {
      throw new Error(`会话消息数量超过上限：${id}`);
    }

    for (const message of messages) {
      const role = (message as { role?: unknown })?.role;

      if (role !== "user" && role !== "assistant") {
        throw new Error(`会话消息角色无效：${id}`);
      }
    }
  }

  for (const [kind, items] of Object.entries(bundle.extensions)) {
    if (!KINDS.includes(kind as (typeof KINDS)[number])) {
      throw new Error(`扩展类型无效：${kind}`);
    }

    if (!Array.isArray(items) || items.length > 500) {
      throw new Error(`扩展数量超过上限：${kind}`);
    }

    const ids = new Set<string>();

    for (const item of items) {
      const extension = item as Record<string, unknown>;
      const id = typeof extension?.id === "string" ? extension.id : "";

      if (!/^[a-z0-9_-]{1,64}$/.test(id)) {
        throw new Error(`扩展 ID 无效：${kind}/${id}`);
      }

      if (typeof extension.name !== "string" || !extension.name.trim()) {
        throw new Error(`扩展名称不能为空：${kind}/${id}`);
      }

      if (ids.has(id)) {
        throw new Error(`扩展 ID 重复：${kind}/${id}`);
      }

      ids.add(id);
    }
  }

  const rawContext = data.context as Record<string, unknown> | undefined;

  if (
    rawContext?.trimStrategy !== undefined &&
    rawContext.trimStrategy !== "summary" &&
    rawContext.trimStrategy !== "recent"
  ) {
    throw new Error("上下文裁剪策略无效");
  }

  const rawAppearance = data.appearance as Record<string, unknown> | undefined;

  if (
    rawAppearance?.theme !== undefined &&
    !["light", "dark", "system"].includes(String(rawAppearance.theme))
  ) {
    throw new Error("外观主题配置无效");
  }

  const rawSecurity = data.security as
    | {
        global?: Record<string, unknown>;
        workspaces?: Record<string, Record<string, unknown>>;
      }
    | undefined;
  const checkPolicy = (policy: Record<string, unknown> | undefined) => {
    if (!policy) {
      return;
    }

    if (policy.fileMode !== undefined && !["write", "read", "deny"].includes(String(policy.fileMode))) {
      throw new Error("文件工具权限配置无效");
    }

    if (policy.shellMode !== undefined && !["ask", "allow", "deny"].includes(String(policy.shellMode))) {
      throw new Error("命令执行权限配置无效");
    }
  };
  checkPolicy(rawSecurity?.global);

  for (const policy of Object.values(rawSecurity?.workspaces ?? {})) {
    checkPolicy(policy);
  }

  const rawObs = data.observability as Record<string, unknown> | undefined;

  if (rawObs?.currency !== undefined && rawObs.currency !== "USD" && rawObs.currency !== "CNY") {
    throw new Error("成本货币配置无效");
  }

  const context = normalizeContextConfig((data.context as Partial<never>) ?? {});
  const security = normalizeSecurityConfig((data.security as Partial<never>) ?? null);
  const appearance = normalizeAppearanceConfig((data.appearance as Partial<never>) ?? null);
  const observability = normalizeObservabilityConfig((data.observability as Partial<never>) ?? null);

  return {
    ...bundle,
    data: {
      ...data,
      context,
      security,
      appearance,
      observability,
      ui: normalizeUiPreferences((data.ui as Partial<never>) ?? null),
    },
  };
};

export const parseBackup = (payload: string): { bundle: BrowserBackupBundle; migrated: boolean } => {
  if (payload.length > MAX_BYTES) {
    throw new Error("备份文件超过 32MB 上限");
  }

  const trimmed = payload.trim();

  if (!trimmed) {
    throw new Error("请选择备份文件或粘贴备份内容");
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error("备份内容不是有效的 JSON");
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("备份内容不是有效的对象");
  }

  const value = parsed as Record<string, unknown>;
  let bundle: BrowserBackupBundle;
  let migrated = false;

  if ("format" in value) {
    if (value.format !== FORMAT) {
      throw new Error("备份格式不受支持");
    }

    const version = typeof value.version === "number" ? value.version : 0;

    if (version > VERSION) {
      throw new Error(`备份版本过高：${version}`);
    }

    migrated = version !== VERSION;
    bundle = {
      format: FORMAT,
      version: VERSION,
      createdAt: typeof value.createdAt === "number" ? value.createdAt : 0,
      data: (value.data as Record<string, unknown>) ?? {},
      sessions: Array.isArray(value.sessions) ? value.sessions : [],
      extensions:
        value.extensions && typeof value.extensions === "object"
          ? (value.extensions as Record<string, unknown[]>)
          : {},
    };
  } else if ("data" in value) {
    migrated = true;
    bundle = {
      format: FORMAT,
      version: VERSION,
      createdAt:
        typeof value.createdAt === "number"
          ? value.createdAt
          : typeof value.exportedAt === "number"
            ? value.exportedAt
            : 0,
      data: (value.data as Record<string, unknown>) ?? {},
      sessions: Array.isArray(value.sessions) ? value.sessions : [],
      extensions:
        value.extensions && typeof value.extensions === "object"
          ? (value.extensions as Record<string, unknown[]>)
          : {},
    };
  } else {
    migrated = true;
    bundle = {
      format: FORMAT,
      version: VERSION,
      createdAt: 0,
      data: value,
      sessions: [],
      extensions: {},
    };
  }

  return { bundle: validateBundle(bundle), migrated };
};
