import { createSignal } from "solid-js";
import { APP_ROUTES } from "@/shared/config/routes";

export type WorkTab = {
  id: string;
  path: string;
};

export const MAX_TABS = 10;
let tabSeq = 0;

const newTab = (path: string): WorkTab => {
  tabSeq += 1;
  return { id: `tab-${tabSeq}`, path };
};

const [tabs, setTabs] = createSignal<WorkTab[]>([newTab(APP_ROUTES.welcome)]);
const [activeTabId, setActiveTabId] = createSignal(tabs()[0].id);

const activeTab = () => tabs().find((tab) => tab.id === activeTabId()) ?? tabs()[0];

const addTab = (): WorkTab | null => {
  if (tabs().length >= MAX_TABS) {
    return null;
  }

  const tab = newTab(APP_ROUTES.welcome);
  setTabs((previous) => [...previous, tab]);
  setActiveTabId(tab.id);
  return tab;
};

const activateTab = (id: string) => {
  if (tabs().some((tab) => tab.id === id)) {
    setActiveTabId(id);
  }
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
  setTabs(next);

  if (activeTabId() !== id) {
    return activeTab();
  }

  const fallback = next[Math.min(index, next.length - 1)];
  setActiveTabId(fallback.id);
  return fallback;
};

const syncPath = (path: string) => {
  setTabs((previous) =>
    previous.map((tab) => (tab.id === activeTabId() && tab.path !== path ? { ...tab, path } : tab)),
  );
};

export const tabStore = {
  tabs,
  activeTabId,
  activeTab,
  addTab,
  activateTab,
  removeTab,
  syncPath,
};
