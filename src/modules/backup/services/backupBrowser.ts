import { normalizeContextConfig } from "@/modules/context/services/contextService";
import { normalizeSecurityConfig } from "@/modules/security/services/securityService";
import {
  normalizeAppearanceConfig,
  normalizeObservabilityConfig,
  normalizeUiPreferences,
} from "@/modules/preferences/services/preferencesService";
import type { BackupCreateResult, BackupInspection } from "../types/backup.types";
import { FORMAT, KINDS, VERSION, parseBackup, type BrowserBackupBundle } from "./backupValidation";

const KEYS = {
  providers: "to-star.providers",
  shortcuts: "to-star.shortcuts",
  welcome: "to-star.welcome-selection",
  multiAgent: "to-star.multi-agent",
  context: "to-star.context-config",
  security: "to-star.tool-security",
  ui: "to-star.ui-preferences",
  appearance: "to-star.appearance",
  observability: "to-star.observability",
  sessions: "to-star.agent-sessions",
};

const readJson = (key: string): unknown => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const readExtensions = (): Record<string, unknown[]> => {
  const result: Record<string, unknown[]> = {};

  for (const kind of KINDS) {
    const parsed = readJson(`to-star.extensions.${kind}`);
    result[kind] = Array.isArray(parsed) ? parsed : [];
  }

  return result;
};

const shortcutsToMap = (raw: unknown): Record<string, string> => {
  if (!Array.isArray(raw)) {
    return {};
  }

  const map: Record<string, string> = {};

  for (const item of raw) {
    if (
      item &&
      typeof item === "object" &&
      typeof (item as Record<string, unknown>).id === "string" &&
      typeof (item as Record<string, unknown>).combo === "string"
    ) {
      map[(item as { id: string }).id] = (item as { combo: string }).combo;
    }
  }

  return map;
};

const buildBrowserBundle = (): BrowserBackupBundle => {
  const providersRaw = readJson(KEYS.providers);
  const sessionsRaw = readJson(KEYS.sessions);

  return {
    format: FORMAT,
    version: VERSION,
    createdAt: Date.now(),
    data: {
      providers: Array.isArray(providersRaw) ? providersRaw : [],
      shortcuts: shortcutsToMap(readJson(KEYS.shortcuts)),
      welcomeSelection: readJson(KEYS.welcome) ?? {
        providerId: null,
        modelId: null,
        thinkingLevel: null,
      },
      multiAgent: readJson(KEYS.multiAgent) ?? {},
      context: normalizeContextConfig((readJson(KEYS.context) as Partial<never>) ?? {}),
      security: normalizeSecurityConfig((readJson(KEYS.security) as Partial<never>) ?? {}),
      ui: normalizeUiPreferences((readJson(KEYS.ui) as Partial<never>) ?? null),
      appearance: normalizeAppearanceConfig((readJson(KEYS.appearance) as Partial<never>) ?? null),
      observability: normalizeObservabilityConfig(
        (readJson(KEYS.observability) as Partial<never>) ?? null,
      ),
    },
    sessions: Array.isArray(sessionsRaw) ? sessionsRaw : [],
    extensions: readExtensions(),
  };
};

const buildInspection = (
  bundle: BrowserBackupBundle,
  migrated: boolean,
): BackupInspection => {
  const data = bundle.data as {
    providers?: Array<{ models?: unknown[]; apiKey?: string }>;
    shortcuts?: Record<string, unknown>;
  };
  const providers = Array.isArray(data.providers) ? data.providers : [];
  const extensionCounts: Record<string, number> = {};
  let extensionCount = 0;

  for (const [kind, items] of Object.entries(bundle.extensions)) {
    extensionCounts[kind] = items.length;
    extensionCount += items.length;
  }

  return {
    formatVersion: VERSION,
    createdAt: bundle.createdAt,
    migrated,
    providerCount: providers.length,
    modelCount: providers.reduce(
      (total, provider) => total + (Array.isArray(provider.models) ? provider.models.length : 0),
      0,
    ),
    sessionCount: bundle.sessions.length,
    archivedCount: bundle.sessions.filter(
      (item) =>
        Boolean(item && typeof item === "object" && (item as { archived?: boolean }).archived),
    ).length,
    messageCount: bundle.sessions.reduce<number>((total, item) => {
      const messages =
        item && typeof item === "object" ? (item as { messages?: unknown[] }).messages : [];
      return total + (Array.isArray(messages) ? messages.length : 0);
    }, 0),
    extensionCount,
    extensionCounts,
    shortcutCount:
      data.shortcuts && typeof data.shortcuts === "object"
        ? Object.keys(data.shortcuts).length
        : 0,
    hasApiKeys: providers.some(
      (provider) => typeof provider.apiKey === "string" && provider.apiKey.trim().length > 0,
    ),
  };
};

const createBrowserBackup = (): BackupCreateResult => {
  const bundle = buildBrowserBundle();
  const content = JSON.stringify(bundle, null, 2);
  return {
    filename: `to-star-backup-${Date.now()}.json`,
    path: "",
    content,
    inspection: buildInspection(bundle, false),
  };
};

const inspectBrowserBackup = (payload: string): BackupInspection => {
  const { bundle, migrated } = parseBackup(payload);
  return buildInspection(bundle, migrated);
};

const restoreBrowserBackup = (payload: string): BackupInspection => {
  const { bundle, migrated } = parseBackup(payload);
  const data = bundle.data;

  localStorage.setItem(KEYS.providers, JSON.stringify(data.providers ?? []));
  localStorage.setItem(KEYS.welcome, JSON.stringify(data.welcomeSelection ?? {}));
  localStorage.setItem(
    KEYS.shortcuts,
    JSON.stringify(
      Object.entries((data.shortcuts as Record<string, string> | undefined) ?? {}).map(
        ([id, combo]) => ({ id, combo }),
      ),
    ),
  );
  localStorage.setItem(KEYS.multiAgent, JSON.stringify(data.multiAgent ?? {}));
  localStorage.setItem(KEYS.context, JSON.stringify(data.context ?? {}));
  localStorage.setItem(KEYS.security, JSON.stringify(data.security ?? {}));
  localStorage.setItem(KEYS.ui, JSON.stringify(data.ui ?? {}));
  localStorage.setItem(KEYS.appearance, JSON.stringify(data.appearance ?? {}));
  localStorage.setItem(KEYS.observability, JSON.stringify(data.observability ?? {}));
  localStorage.setItem(
    KEYS.sessions,
    JSON.stringify(
      bundle.sessions.map((item) => {
        const session = item as Record<string, unknown>;
        return { ...session, id: session.id, workspace: "", archived: Boolean(session.archived) };
      }),
    ),
  );

  for (const kind of KINDS) {
    localStorage.setItem(
      `to-star.extensions.${kind}`,
      JSON.stringify(bundle.extensions[kind] ?? []),
    );
  }

  return buildInspection(bundle, migrated);
};

export const getBrowserOverview = () => buildInspection(buildBrowserBundle(), false);

export const createBrowserBackupFile = () => createBrowserBackup();

export const inspectBrowserBackupPayload = (payload: string) => inspectBrowserBackup(payload);

export const restoreBrowserBackupPayload = (payload: string) => restoreBrowserBackup(payload);
