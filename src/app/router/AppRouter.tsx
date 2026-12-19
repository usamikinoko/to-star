import { HashRouter, Navigate, Route } from "@solidjs/router";
import { WorkbenchLayout } from "@/layouts/workbench/WorkbenchLayout";
import { NotFoundPage } from "@/pages/notfound/NotFoundPage";
import { SettingPage } from "@/pages/setting/SettingPage";
import { WelcomePage } from "@/pages/welcome/WelcomePage";
import { WorkspacePage } from "@/pages/workspace/WorkspacePage";
import { APP_ROUTES } from "@/shared/config/routes";

const HomeRedirect = () => <Navigate href={APP_ROUTES.welcome} />;
const NotFoundRedirect = () => <Navigate href={APP_ROUTES.notFound} />;

export const AppRouter = () => (
  <HashRouter root={WorkbenchLayout}>
    <Route path="/" component={HomeRedirect} />
    <Route path={APP_ROUTES.welcome} component={WelcomePage} />
    <Route path={APP_ROUTES.workspace} component={HomeRedirect} />
    <Route path={`${APP_ROUTES.workspace}/:workId`} component={WorkspacePage} />
    <Route path={APP_ROUTES.setting} component={SettingPage} />
    <Route path={APP_ROUTES.notFound} component={NotFoundPage} />
    <Route path="*" component={NotFoundRedirect} />
  </HashRouter>
);
