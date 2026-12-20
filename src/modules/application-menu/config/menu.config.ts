import { APP_ROUTES } from "@/shared/config/routes";
import type { ApplicationMenuSection } from "../types/menu.types";

export const APPLICATION_MENU_SECTIONS: ApplicationMenuSection[] = [
  {
    id: "file",
    label: "文件",
    items: [
      { id: "new-session", label: "新建会话" },
      { id: "close-window", label: "关闭窗口" },
    ],
  },
  {
    id: "edit",
    label: "编辑",
    items: [
      { id: "copy", label: "复制", shortcut: "ctrl+c" },
      { id: "paste", label: "粘贴", shortcut: "ctrl+v" },
      { id: "cut", label: "剪切", shortcut: "ctrl+x" },
    ],
  },
  { id: "view", label: "视图", items: [] },
  {
    id: "help",
    label: "帮助",
    items: [
      { id: "about", label: "关于" },
      { id: "repository", label: "源码仓库" },
      { id: "devtools", label: "开发者工具" },
    ],
  },
  {
    id: "navigation",
    label: "导航",
    items: [
      { id: "workspace", label: "工作区", href: APP_ROUTES.workspace },
      { id: "preferences", label: "首选项", href: APP_ROUTES.setting },
      { id: "dashboard", label: "信息看板", href: APP_ROUTES.dashboard },
    ],
  },
];
