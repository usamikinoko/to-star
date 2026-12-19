import { createEffect, createMemo, createSignal, on, onCleanup, Show } from "solid-js";
import { useNavigate, useParams } from "@solidjs/router";
import { AgentSessionUsage } from "@/modules/agent/components/AgentSessionUsage";
import { AgentSidebar } from "@/modules/agent/components/AgentSidebar";
import { AgentThread } from "@/modules/agent/components/AgentThread";
import { agentStore } from "@/modules/agent/state/agentStore";
import { takePendingPrompt } from "@/modules/agent/state/pendingPrompt";
import type { AgentSessionSummary } from "@/modules/agent/types/agent.types";
import { logError, logInfo, logWarn } from "@/modules/logging/services/logger";
import { notifyError, notifyInfo } from "@/modules/message/state/messageStore";
import {
  PromptComposer,
  type PromptSubmitPayload,
} from "@/modules/prompt/components/PromptComposer";
import { APP_ROUTES } from "@/shared/config/routes";
import { getErrorMessage } from "@/shared/lib/backend";
import { askConfirm } from "@/shared/ui/confirm";
import { RenameDialog } from "@/shared/ui/rename-dialog";

export const WorkspacePage = () => {
  const params = useParams<{ workId?: string }>();
  const navigate = useNavigate();
  const [now, setNow] = createSignal(Date.now());
  const [renameTarget, setRenameTarget] = createSignal<AgentSessionSummary | null>(null);
  let loadSeq = 0;

  const activeId = () => agentStore.activeId();
  const activeLive = createMemo(() => {
    const id = activeId();
    return id ? agentStore.live()[id] : undefined;
  });
  const activeSession = createMemo(() => {
    const session = agentStore.session();
    return session && session.id === activeId() ? session : null;
  });
  const activeSummary = createMemo(() =>
    agentStore.sessions().find((session) => session.id === activeId()),
  );
  const busy = createMemo(() => Boolean(activeLive()));

  createEffect(() => {
    if (!busy()) {
      return;
    }

    setNow(Date.now());
    const timer = window.setInterval(() => {
      if (!document.hidden) {
        setNow(Date.now());
      }
    }, 200);
    onCleanup(() => window.clearInterval(timer));
  });

  const status = () => {
    const live = activeLive();

    if (!live) {
      return "";
    }

    return `生成中 · ${(Math.max(now() - live.startedAt, 0) / 1000).toFixed(1)}s`;
  };

  const load = (id: string) => {
    const seq = ++loadSeq;

    void (async () => {
      try {
        await agentStore.refreshSessions();

        if (seq !== loadSeq) {
          return;
        }

        await agentStore.openSession(id);

        if (seq !== loadSeq) {
          return;
        }

        const pending = takePendingPrompt(id);

        if (pending) {
          void agentStore.sendPrompt(pending.text, pending.config, id);
        }

        logInfo("workspace", `进入会话：${id}`);
      } catch (error) {
        if (seq !== loadSeq) {
          return;
        }

        logWarn("workspace", `打开会话失败：${getErrorMessage(error)}`);
        navigate(APP_ROUTES.welcome, { replace: true });
      }
    })();
  };

  createEffect(
    on(() => params.workId, (id) => {
      if (id) {
        load(id);
      } else {
        navigate(APP_ROUTES.welcome, { replace: true });
      }
    }),
  );

  const handleNewTask = async () => {
    try {
      const summary = await agentStore.createSession();
      navigate(`${APP_ROUTES.workspace}/${summary.id}`);
    } catch (error) {
      const message = getErrorMessage(error);
      logError("workspace", `新建任务失败：${message}`);
      notifyError(message);
    }
  };

  const handleOpenSession = (id: string) => {
    if (id !== activeId()) {
      navigate(`${APP_ROUTES.workspace}/${id}`);
    }
  };

  const handleReveal = (id: string) => {
    void agentStore.revealSession(id).catch((error) => {
      const message = getErrorMessage(error);
      logWarn("workspace", `打开会话目录失败：${message}`);
      notifyError(message);
    });
  };

  const handleRequestRename = async (session: AgentSessionSummary, title: string) => {
    try {
      await agentStore.renameSession(session.id, title);
      notifyInfo(`已重命名为「${title}」`);
    } catch (error) {
      const message = getErrorMessage(error);
      logError("workspace", `重命名会话失败：${message}`);
      notifyError(message);
      throw error;
    }
  };

  const handleRequestDelete = async (session: AgentSessionSummary) => {
    const confirmed = await askConfirm({
      title: "删除对话",
      message: `「${session.title || "新会话"}」的对话记录与会话目录会被一并删除，不可恢复。`,
      confirmText: "删除",
      danger: true,
    });

    if (!confirmed) {
      return;
    }

    const wasActive = activeId() === session.id;

    try {
      const remaining = await agentStore.deleteSession(session.id);
      notifyInfo(`已删除对话「${session.title || "新会话"}」`);

      if (wasActive) {
        const next = remaining[0];

        if (next) {
          navigate(`${APP_ROUTES.workspace}/${next.id}`, { replace: true });
        } else {
          navigate(APP_ROUTES.welcome, { replace: true });
        }
      }
    } catch (error) {
      const message = getErrorMessage(error);
      logError("workspace", `删除会话失败：${message}`);
      notifyError(message);
    }
  };

  const handleSubmit = (payload: PromptSubmitPayload) => {
    const id = activeId();

    if (!id) {
      return;
    }

    return agentStore.sendPrompt(
      payload.text,
      {
        providerId: payload.provider.id,
        modelId: payload.model.id,
        thinkingLevel: payload.thinkingLevel,
      },
      id,
    );
  };

  return (
    <div class="flex h-full w-full overflow-hidden">
      <AgentSidebar
        activeId={activeId()}
        sessions={agentStore.sessions()}
        onNewTask={() => void handleNewTask()}
        onOpenSession={handleOpenSession}
        onReveal={handleReveal}
        onRequestRename={(session) => setRenameTarget(session)}
        onRequestDelete={(session) => void handleRequestDelete(session)}
      />

      <div class="flex min-h-0 min-w-0 flex-1 flex-col">
        <header class="flex h-11 shrink-0 items-center border-b border-border">
          <div class="mx-auto flex h-full w-full max-w-[980px] items-center justify-between gap-3 px-6">
            <span class="min-w-0 truncate text-[13px] font-medium text-foreground">
              {activeSession()?.title || activeSummary()?.title || "新会话"}
            </span>
            <span class="shrink-0 text-[11.5px] tabular-nums text-muted-foreground">
              {status()}
            </span>
          </div>
        </header>

        <AgentThread />

        <div class="shrink-0 px-6 pb-3 pt-2">
          <div class="mx-auto flex w-full max-w-[980px] flex-col gap-2">
            <PromptComposer
              busy={busy()}
              onStop={() => {
                const id = activeId();

                if (id) {
                  void agentStore.stopSession(id);
                }
              }}
              onSubmit={handleSubmit}
            />
            <Show when={activeSession()}>
              {(session) => <AgentSessionUsage session={session()} />}
            </Show>
          </div>
        </div>
      </div>
      <Show when={renameTarget()}>
        {(session) => (
          <RenameDialog
            title="重命名对话"
            initialValue={session().title || "新会话"}
            placeholder="输入会话名称"
            onClose={() => setRenameTarget(null)}
            onConfirm={(value) => handleRequestRename(session(), value)}
          />
        )}
      </Show>
    </div>
  );
};
