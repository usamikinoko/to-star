import { onMount } from "solid-js";
import { useNavigate } from "@solidjs/router";
import { agentStore } from "@/modules/agent/state/agentStore";
import { APP_ROUTES } from "@/shared/config/routes";

export const WorkspaceIndexPage = () => {
  const navigate = useNavigate();

  onMount(() => {
    void (async () => {
      try {
        const sessions = await agentStore.refreshSessions();
        const recent = [...sessions]
          .filter((item) => !item.archived)
          .sort((left, right) => right.updatedAt - left.updatedAt)[0];

        if (recent) {
          navigate(`${APP_ROUTES.workspace}/${recent.id}`, { replace: true });
          return;
        }

        const created = await agentStore.createSession();
        navigate(`${APP_ROUTES.workspace}/${created.id}`, { replace: true });
      } catch {
        navigate(APP_ROUTES.welcome, { replace: true });
      }
    })();
  });

  return <div class="h-full w-full" />;
};
