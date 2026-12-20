import { createEffect, createMemo, createSignal, on, onCleanup, Show } from "solid-js";
import { useNavigate, useParams } from "@solidjs/router";
import { AgentSessionUsage } from "@/modules/agent/components/AgentSessionUsage";
import { AgentSidebar } from "@/modules/agent/components/AgentSidebar";
import { AgentThread } from "@/modules/agent/components/AgentThread";
import { ImportSessionDialog } from "@/modules/agent/components/ImportSessionDialog";
import * as agentApi from "@/modules/agent/services/agentApi";
import { agentStore } from "@/modules/agent/state/agentStore";
import { takePendingPrompt } from "@/modules/agent/state/pendingPrompt";
import type { AgentSessionSummary } from "@/modules/agent/types/agent.types";
import { downloadSessionExport } from "@/modules/agent/utils/sessionExport";
import { logError, logInfo, logWarn } from "@/modules/logging/services/logger";
import { notifyError, notifyInfo } from "@/modules/message/state/messageStore";
import {
  PromptComposer,
  type PromptSubmitPayload,
} from "@/modules/prompt/components/PromptComposer";
import { APP_ROUTES } from "@/shared/config/routes";
import { getErrorMessage, isTauriRuntime } from "@/shared/lib/backend";
import { askConfirm } from "@/shared/ui/confirm";
import { ShieldIcon } from "@/shared/ui/icons/AgentIcons";
import { RenameDialog } from "@/shared/ui/rename-dialog";
import { WorkspaceSecurityDialog } from "@/modules/security/components/WorkspaceSecurityDialog";

export const WorkspacePage = () => {
  const params = useParams<{ workId?: string }>();
  const navigate = useNavigate();
  const [now, setNow] = createSignal(Date.now());
  const [renameTarget, setRenameTarget] = createSignal<AgentSessionSummary | null>(null);
  const [importing, setImporting] = createSignal(false);
  const [securityOpen, setSecurityOpen] = createSignal(false);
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

  const handleExport = async (session: AgentSessionSummary) => {
    try {
      const result = await agentApi.exportSession(session.id);

      if (!isTauriRuntime()) {
        downloadSessionExport(result);
      }

      notifyInfo(isTauriRuntime() ? `已导出到 ${result.path}` : `已导出 ${result.filename}`);
    } catch (error) {
      const message = getErrorMessage(error);
      logError("agent", `导出会话失败：${message}`);
      notifyError(message);
    }
  };

  const handleImport = async (payload: string) => {
    const summary = await agentApi.importSession(payload);
    await agentStore.refreshSessions();
    notifyInfo(`已导入会话「${summary.title || "新会话"}」`);
    navigate(`${APP_ROUTES.workspace}/${summary.id}`);
  };

  const handleArchive = async (session: AgentSessionSummary, archived: boolean) => {
    try {
      await agentApi.setSessionArchived(session.id, archived);
      const all = await agentStore.refreshSessions();

      if (!archived) {
        notifyInfo(`已恢复会话「${session.title || "新会话"}」`);
        return;
      }

      notifyInfo(`已归档会话「${session.title || "新会话"}」`);

      if (activeId() === session.id) {
        const next = all.find((item) => !item.archived);

        if (next) {
          navigate(`${APP_ROUTES.workspace}/${next.id}`, { replace: true });
        } else {
          navigate(APP_ROUTES.welcome, { replace: true });
        }
      }
    } catch (error) {
      const message = getErrorMessage(error);
      logError("agent", archived ? `归档会话失败：${message}` : `恢复会话失败：${message}`);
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
        onExport={(session) => void handleExport(session)}
        onArchive={(session, archived) => void handleArchive(session, archived)}
        onRequestImport={() => setImporting(true)}
      />

      <div class="flex min-h-0 min-w-0 flex-1 flex-col">
        <header class="flex h-11 shrink-0 items-center border-b border-border">
          <div class="mx-auto flex h-full w-full max-w-[980px] items-center justify-between gap-3 px-6">
            <span class="min-w-0 truncate text-[13px] font-medium text-foreground">
              {activeSession()?.title || activeSummary()?.title || "新会话"}
            </span>
            <div class="flex shrink-0 items-center gap-3">
              <span class="text-[11.5px] tabular-nums text-muted-foreground">
                {status()}
              </span>
              <button
                type="button"
                aria-label="工作区权限"
                title="工作区权限"
                class="inline-flex h-8 items-center gap-2 rounded-[4px] px-3 text-[12px] leading-4 text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40"
                onClick={() => setSecurityOpen(true)}
              >
                <ShieldIcon class="h-3.5 w-3.5" />
                <span>权限</span>
              </button>
            </div>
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
      <Show when={importing()}>
        <ImportSessionDialog
          onClose={() => setImporting(false)}
          onImport={handleImport}
        />
      </Show>
      <WorkspaceSecurityDialog
        open={securityOpen()}
        workspace={activeSession()?.workspace ?? activeSummary()?.workspace ?? ""}
        onClose={() => setSecurityOpen(false)}
      />
    </div>
  );
};
