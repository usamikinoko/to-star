import { HashRouter, Navigate, Route } from "@solidjs/router";
import { WorkbenchLayout } from "@/layouts/workbench/WorkbenchLayout";
import { tabStore } from "@/modules/tabs/state/tabStore";
import { AboutPage } from "@/pages/about/AboutPage";
import { DashboardPage } from "@/pages/dashboard/DashboardPage";
import { NotFoundPage } from "@/pages/notfound/NotFoundPage";
import { SettingPage } from "@/pages/setting/SettingPage";
import { WelcomePage } from "@/pages/welcome/WelcomePage";
import { WorkspaceIndexPage } from "@/pages/workspace/WorkspaceIndexPage";
import { WorkspacePage } from "@/pages/workspace/WorkspacePage";
import { APP_ROUTES } from "@/shared/config/routes";

const InitialRedirect = () => <Navigate href={tabStore.startupPath()} />;
const NotFoundRedirect = () => <Navigate href={APP_ROUTES.notFound} />;

export const AppRouter = () => (
  <HashRouter root={WorkbenchLayout}>
    <Route path="/" component={InitialRedirect} />
    <Route path={APP_ROUTES.welcome} component={WelcomePage} />
    <Route path={APP_ROUTES.workspace} component={WorkspaceIndexPage} />
    <Route path={`${APP_ROUTES.workspace}/:workId`} component={WorkspacePage} />
    <Route path={APP_ROUTES.dashboard} component={DashboardPage} />
    <Route path={APP_ROUTES.about} component={AboutPage} />
    <Route path={APP_ROUTES.setting} component={SettingPage} />
    <Route path={APP_ROUTES.notFound} component={NotFoundPage} />
    <Route path="*" component={NotFoundRedirect} />
  </HashRouter>
);
