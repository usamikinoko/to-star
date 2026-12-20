import { agentStore } from "@/modules/agent/state/agentStore";
import { APP_ROUTES } from "@/shared/config/routes";

export type TabIconKind = "welcome" | "workspace" | "settings" | "notfound" | "dashboard" | "about";

export type TabMeta = {
  title: string;
  icon: TabIconKind;
};

const NEW_SESSION_TITLE = "新会话";

export const tabTitleOf = (path: string) => tabMetaOf(path).title;

export const tabMetaOf = (path: string): TabMeta => {
  const clean = path.split("?")[0]?.split("#")[0] ?? path;

  if (clean === APP_ROUTES.setting) {
    return { title: "设置", icon: "settings" };
  }

  if (clean === APP_ROUTES.workspace) {
    return { title: "工作区", icon: "workspace" };
  }

  if (clean === APP_ROUTES.dashboard) {
    return { title: "信息看板", icon: "dashboard" };
  }

  if (clean === APP_ROUTES.about) {
    return { title: "关于", icon: "about" };
  }

  if (clean === APP_ROUTES.notFound) {
    return { title: "未找到页面", icon: "notfound" };
  }

  if (clean.startsWith(`${APP_ROUTES.workspace}/`)) {
    const id = decodeURIComponent(clean.slice(`${APP_ROUTES.workspace}/`.length));
    const summary = agentStore.sessions().find((session) => session.id === id);
    const loaded = agentStore.session();
    const title =
      summary?.title?.trim() || (loaded?.id === id ? loaded.title.trim() : "") || NEW_SESSION_TITLE;
    return { title, icon: "workspace" };
  }

  if (clean === APP_ROUTES.welcome || clean === "/") {
    return { title: "欢迎", icon: "welcome" };
  }

  return { title: "To Star", icon: "welcome" };
};
