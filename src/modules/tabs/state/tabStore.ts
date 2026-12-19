import { createSignal } from "solid-js";
import { isSettingPath } from "@/app/router/history/routeHistory";
import { APP_ROUTES } from "@/shared/config/routes";
import {
  loadTabSnapshot,
  MAX_TABS,
  saveTabSnapshot,
  TAB_STATE_VERSION,
  type TabSnapshot,
  type ViewportMemory,
} from "./tabPersistence";

export { MAX_TABS };

export type WorkTab = {
  id: string;
  path: string;
  history: string[];
  customTitle?: string;
};

const HISTORY_LIMIT = 32;
const VIEWPORT_SAVE_DELAY = 300;
const STATE_SAVE_DELAY = 120;
const restored = loadTabSnapshot();
const restoredTabs: WorkTab[] = restored
  ? restored.tabs.map((tab) => ({
      id: tab.id,
      path: tab.path,
      history: tab.history,
      customTitle: tab.customTitle,
    }))
  : [];
let tabSeq = restoredTabs.reduce((max, tab) => {
  const match = /^tab-(\d+)$/.exec(tab.id);
  return match ? Math.max(max, Number(match[1])) : max;
}, 0);

const newTab = (path: string): WorkTab => {
  tabSeq += 1;
  return { id: `tab-${tabSeq}`, path, history: [] };
};

const initialTabs = restoredTabs.length > 0 ? restoredTabs : [newTab(APP_ROUTES.welcome)];
const initialActiveId =
  restored && initialTabs.some((tab) => tab.id === restored.activeTabId)
    ? restored.activeTabId
    : initialTabs[0].id;
const [tabs, setTabs] = createSignal<WorkTab[]>(initialTabs);
const [activeTabId, setActiveTabId] = createSignal(initialActiveId);
const viewports = new Map<string, ViewportMemory>();
const settingsSections = new Map<string, string>();
const extensionKinds = new Map<string, string>();

if (restored) {
  for (const [id, entry] of Object.entries(restored.viewports)) {
    viewports.set(id, entry);
  }

  for (const [id, section] of Object.entries(restored.settingsSections)) {
    settingsSections.set(id, section);
  }

  for (const [id, kind] of Object.entries(restored.extensionKinds)) {
    extensionKinds.set(id, kind);
  }
}

let persistTimer: number | undefined;
let lastSerialized = "";

const buildSnapshot = (): TabSnapshot => {
  const current = tabs();
  const viewportEntries: Record<string, ViewportMemory> = {};
  const sectionEntries: Record<string, string> = {};
  const kindEntries: Record<string, string> = {};

  for (const tab of current) {
    const entry = viewports.get(tab.id);

    if (entry && entry.path === tab.path) {
      viewportEntries[tab.id] = { path: entry.path, top: entry.top };
    }

    const section = settingsSections.get(tab.id);

    if (section) {
      sectionEntries[tab.id] = section;
    }

    const kind = extensionKinds.get(tab.id);

    if (kind) {
      kindEntries[tab.id] = kind;
    }
  }

  return {
    version: TAB_STATE_VERSION,
    savedAt: Date.now(),
    activeTabId: activeTabId(),
    tabs: current.map((tab) => ({
      id: tab.id,
      path: tab.path,
      history: tab.history.slice(-HISTORY_LIMIT),
      ...(tab.customTitle ? { customTitle: tab.customTitle } : {}),
    })),
    viewports: viewportEntries,
    settingsSections: sectionEntries,
    extensionKinds: kindEntries,
  };
};

const persistNow = () => {
  if (persistTimer !== undefined) {
    window.clearTimeout(persistTimer);
    persistTimer = undefined;
  }

  const snapshot = buildSnapshot();
  const serialized = JSON.stringify(snapshot);

  if (serialized === lastSerialized) {
    return;
  }

  lastSerialized = serialized;
  saveTabSnapshot(snapshot);
};

const schedulePersist = (delay = STATE_SAVE_DELAY) => {
  if (typeof window === "undefined") {
    return;
  }

  if (persistTimer !== undefined) {
    window.clearTimeout(persistTimer);
  }

  persistTimer = window.setTimeout(() => {
    persistTimer = undefined;
    persistNow();
  }, delay);
};

const activeTab = () => tabs().find((tab) => tab.id === activeTabId()) ?? tabs()[0];

const addTab = (): WorkTab | null => {
  if (tabs().length >= MAX_TABS) {
    return null;
  }

  const tab = newTab(APP_ROUTES.welcome);
  setTabs((previous) => [...previous, tab]);
  setActiveTabId(tab.id);
  schedulePersist();
  return tab;
};

const activateTab = (id: string) => {
  if (id === activeTabId() || !tabs().some((tab) => tab.id === id)) {
    return;
  }

  setActiveTabId(id);
  schedulePersist();
};

const removeTab = (id: string): WorkTab | null => {
  const current = tabs();

  if (current.length <= 1) {
    return null;
  }

  const index = current.findIndex((tab) => tab.id === id);

  if (index < 0) {
    return activeTab();
  }

  const next = current.filter((tab) => tab.id !== id);
  viewports.delete(id);
  settingsSections.delete(id);
  extensionKinds.delete(id);
  setTabs(next);
  schedulePersist();

  if (activeTabId() !== id) {
    return activeTab();
  }

  const fallback = next[Math.min(index, next.length - 1)];
  setActiveTabId(fallback.id);
  return fallback;
};

const renameTab = (id: string, title: string) => {
  const trimmed = title.trim().slice(0, 80);
  setTabs((previous) =>
    previous.map((tab) =>
      tab.id === id ? { ...tab, customTitle: trimmed || undefined } : tab,
    ),
  );
  schedulePersist();
};

const syncPath = (path: string) => {
  const current = activeTab();

  if (!current || current.path === path) {
    return;
  }

  viewports.delete(current.id);
  setTabs((previous) =>
    previous.map((tab) => (tab.id === current.id ? { ...tab, path } : tab)),
  );
  schedulePersist();
};

const recordVisit = (path: string) => {
  if (isSettingPath(path) || path === APP_ROUTES.workspace) {
    return;
  }

  const current = activeTab();

  if (!current || current.history[current.history.length - 1] === path) {
    return;
  }

  const history = [...current.history, path];

  if (history.length > HISTORY_LIMIT) {
    history.shift();
  }

  setTabs((previous) =>
    previous.map((tab) => (tab.id === current.id ? { ...tab, history } : tab)),
  );
  schedulePersist();
};

const takePreviousPath = () => {
  const current = activeTab();

  if (!current || current.history.length === 0) {
    return APP_ROUTES.welcome;
  }

  const previous = current.history[current.history.length - 1];
  setTabs((items) =>
    items.map((tab) =>
      tab.id === current.id ? { ...tab, history: tab.history.slice(0, -1) } : tab,
    ),
  );
  schedulePersist();
  return previous;
};

const recordViewport = (top: number) => {
  const current = activeTab();

  if (!current) {
    return;
  }

  const value = Math.max(0, Math.round(top));
  const existing = viewports.get(current.id);

  if (existing && existing.path === current.path && existing.top === value) {
    return;
  }

  viewports.set(current.id, { path: current.path, top: value });
  schedulePersist(VIEWPORT_SAVE_DELAY);
};

const savedViewport = (tabId = activeTabId()) => {
  const tab = tabs().find((item) => item.id === tabId);
  const entry = viewports.get(tabId);
  return tab && entry && entry.path === tab.path ? entry.top : null;
};

const setSettingsSection = (section: string) => {
  const current = activeTab();

  if (!current || settingsSections.get(current.id) === section) {
    return;
  }

  settingsSections.set(current.id, section);
  schedulePersist();
};

const settingsSectionOf = (tabId = activeTabId()) =>
  settingsSections.get(tabId) ?? "preferences";

const setExtensionKind = (kind: string) => {
  const current = activeTab();

  if (!current || extensionKinds.get(current.id) === kind) {
    return;
  }

  extensionKinds.set(current.id, kind);
  schedulePersist();
};

const extensionKindOf = (tabId = activeTabId()) => extensionKinds.get(tabId) ?? "skill";

const startupPath = () => activeTab()?.path ?? APP_ROUTES.welcome;

export const tabStore = {
  tabs,
  activeTabId,
  activeTab,
  startupPath,
  addTab,
  activateTab,
  removeTab,
  renameTab,
  syncPath,
  recordVisit,
  takePreviousPath,
  recordViewport,
  savedViewport,
  setSettingsSection,
  settingsSectionOf,
  setExtensionKind,
  extensionKindOf,
  flushPersist: persistNow,
};
