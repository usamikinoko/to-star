import { APP_ROUTES } from "@/shared/config/routes";

const HISTORY_LIMIT = 32;
const visitedRoutes: string[] = [];

export const isSettingPath = (pathname: string) =>
  pathname === APP_ROUTES.setting || pathname.startsWith(`${APP_ROUTES.setting}/`);

export const recordRouteVisit = (pathname: string) => {
  if (isSettingPath(pathname)) {
    return;
  }

  if (visitedRoutes[visitedRoutes.length - 1] === pathname) {
    return;
  }

  visitedRoutes.push(pathname);

  if (visitedRoutes.length > HISTORY_LIMIT) {
    visitedRoutes.shift();
  }
};

export const popPreviousRoute = () => visitedRoutes.pop() ?? APP_ROUTES.welcome;
