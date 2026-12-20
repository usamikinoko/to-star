import { isSettingPath } from "@/app/router/history/routeHistory";
import { APP_ROUTES } from "@/shared/config/routes";

export const MAX_TABS = 10;
export const TAB_STATE_VERSION = 1;
const HISTORY_LIMIT = 32;
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const STORAGE_KEY = "to-star.tabs.v1";

export type StoredTab = {
  id: string;
  path: string;
  history: string[];
  customTitle?: string;
};

export type ViewportMemory = {
  path: string;
  top: number;
};

export type TabSnapshot = {
  version: number;
  savedAt: number;
  activeTabId: string;
  tabs: StoredTab[];
  viewports: Record<string, ViewportMemory>;
  settingsSections: Record<string, string>;
  extensionKinds: Record<string, string>;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const validPath = (value: unknown): value is string => {
  if (typeof value !== "string") {
    return false;
  }

  return (
    value === APP_ROUTES.welcome ||
    value === APP_ROUTES.setting ||
    value === APP_ROUTES.workspace ||
    value === APP_ROUTES.dashboard ||
    value === APP_ROUTES.about ||
    value === APP_ROUTES.notFound ||
    value.startsWith(`${APP_ROUTES.workspace}/`)
  );
};

const sanitizeTab = (value: unknown): StoredTab | null => {
  if (!isRecord(value)) {
    return null;
  }

  const id = typeof value.id === "string" ? value.id.trim() : "";
  const path = validPath(value.path) ? value.path : null;

  if (!id || id.length > 64 || !path) {
    return null;
  }

  const history = Array.isArray(value.history)
    ? value.history
        .filter((item): item is string => validPath(item) && !isSettingPath(item))
        .slice(-HISTORY_LIMIT)
    : [];
  const title =
    typeof value.customTitle === "string" && value.customTitle.trim()
      ? value.customTitle.trim().slice(0, 80)
      : undefined;

  return {
    id,
    path,
    history,
    ...(title ? { customTitle: title } : {}),
  };
};

const removeStored = () => {
  if (typeof window === "undefined") {
    return;
  }

  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    return;
  }
};

export const loadTabSnapshot = (): TabSnapshot | null => {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY);

    if (!raw) {
      return null;
    }

    const parsed: unknown = JSON.parse(raw);

    if (
      !isRecord(parsed) ||
      parsed.version !== TAB_STATE_VERSION ||
      typeof parsed.savedAt !== "number" ||
      Date.now() - parsed.savedAt > MAX_AGE_MS ||
      Date.now() < parsed.savedAt
    ) {
      removeStored();
      return null;
    }

    const seen = new Set<string>();
    const tabs: StoredTab[] = [];

    if (Array.isArray(parsed.tabs)) {
      for (const rawTab of parsed.tabs) {
        const tab = sanitizeTab(rawTab);

        if (tab && !seen.has(tab.id)) {
          seen.add(tab.id);
          tabs.push(tab);
        }

        if (tabs.length >= MAX_TABS) {
          break;
        }
      }
    }

    if (tabs.length === 0) {
      removeStored();
      return null;
    }

    const activeTabId =
      typeof parsed.activeTabId === "string" && seen.has(parsed.activeTabId)
        ? parsed.activeTabId
        : tabs[0].id;
    const viewports: Record<string, ViewportMemory> = {};

    if (isRecord(parsed.viewports)) {
      for (const [id, rawEntry] of Object.entries(parsed.viewports)) {
        if (!seen.has(id) || !isRecord(rawEntry)) {
          continue;
        }

        const path = validPath(rawEntry.path) ? rawEntry.path : null;
        const top = typeof rawEntry.top === "number" ? rawEntry.top : NaN;

        if (!path || !Number.isFinite(top) || top < 0) {
          continue;
        }

        const tab = tabs.find((item) => item.id === id);

        if (tab?.path === path) {
          viewports[id] = { path, top: Math.min(Math.round(top), 10_000_000) };
        }
      }
    }

    const settingsSections: Record<string, string> = {};

    if (isRecord(parsed.settingsSections)) {
      for (const [id, section] of Object.entries(parsed.settingsSections)) {
        if (seen.has(id) && typeof section === "string" && section.length <= 64) {
          settingsSections[id] = section;
        }
      }
    }

    const extensionKinds: Record<string, string> = {};

    if (isRecord(parsed.extensionKinds)) {
      for (const [id, kind] of Object.entries(parsed.extensionKinds)) {
        if (seen.has(id) && typeof kind === "string" && kind.length <= 16) {
          extensionKinds[id] = kind;
        }
      }
    }

    return {
      version: TAB_STATE_VERSION,
      savedAt: parsed.savedAt,
      activeTabId,
      tabs,
      viewports,
      settingsSections,
      extensionKinds,
    };
  } catch {
    removeStored();
    return null;
  }
};

export const saveTabSnapshot = (snapshot: TabSnapshot) => {
  if (typeof window === "undefined") {
    return;
  }

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    return;
  }
};
