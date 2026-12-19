import { APP_ROUTES } from "@/shared/config/routes";
import type { ApplicationMenuSection } from "../types/menu.types";

export const APPLICATION_MENU_SECTIONS: ApplicationMenuSection[] = [
  { id: "file", label: "文件", items: [] },
  { id: "edit", label: "编辑", items: [] },
  { id: "view", label: "视图", items: [] },
  { id: "help", label: "帮助", items: [] },
  {
    id: "setting",
    label: "设置",
    items: [
      { id: "workspace", label: "工作区", href: APP_ROUTES.workspace },
      { id: "preferences", label: "首选项", href: APP_ROUTES.setting },
    ],
  },
];
