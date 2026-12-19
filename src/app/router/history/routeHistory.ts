import { APP_ROUTES } from "@/shared/config/routes";

export const isSettingPath = (pathname: string) =>
  pathname === APP_ROUTES.setting || pathname.startsWith(`${APP_ROUTES.setting}/`);
