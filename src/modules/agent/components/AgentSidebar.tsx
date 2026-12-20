import { createEffect, createMemo, createSignal, For, on, onCleanup, onMount, Show } from "solid-js";
import { logError, logWarn } from "@/modules/logging/services/logger";
import { notifyError, notifyInfo } from "@/modules/message/state/messageStore";
import { getErrorMessage } from "@/shared/lib/backend";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { ContextMenu } from "@/shared/ui/context-menu";
import { PlusIcon } from "@/shared/ui/icons/ActionIcons";
import { ArchiveIcon, UploadIcon } from "@/shared/ui/icons/AgentIcons";
import { SearchField } from "@/shared/ui/search-field";
import { writeClipboardText } from "@/shared/lib/clipboard";
import * as agentApi from "../services/agentApi";
import { agentStore } from "../state/agentStore";
import type { AgentSessionSummary } from "../types/agent.types";
import { formatRelativeTime } from "../utils/format";
import { sessionToMarkdown } from "../utils/sessionMarkdown";

type AgentSidebarProps = {
  activeId: string | null;
  sessions: AgentSessionSummary[];
  onNewTask: () => void;
  onOpenSession: (id: string) => void;
  onReveal: (id: string) => void;
  onRequestRename: (session: AgentSessionSummary) => void;
  onRequestDelete: (session: AgentSessionSummary) => void;
  onExport: (session: AgentSessionSummary) => void;
  onArchive: (session: AgentSessionSummary, archived: boolean) => void;
  onRequestImport: () => void;
};

type MenuState = {
  x: number;
  y: number;
  session: AgentSessionSummary;
};

export const AgentSidebar = (props: AgentSidebarProps) => {
  const [now, setNow] = createSignal(Date.now());
  const [query, setQuery] = createSignal("");
  const [results, setResults] = createSignal<AgentSessionSummary[] | null>(null);
  const [searching, setSearching] = createSignal(false);
  const [menu, setMenu] = createSignal<MenuState | null>(null);
  const [showArchived, setShowArchived] = createSignal(false);
  let searchSeq = 0;

  const keyword = () => query().trim();
  const activeSessions = createMemo(() =>
    props.sessions.filter((session) => !session.archived),
  );
  const archivedSessions = createMemo(() =>
    props.sessions.filter((session) => Boolean(session.archived)),
  );
  const baseSessions = () => (showArchived() ? archivedSessions() : activeSessions());
  const visibleSessions = createMemo(() => {
    if (!keyword()) {
      return baseSessions();
    }

    return (results() ?? []).filter(
      (session) => Boolean(session.archived) === showArchived(),
    );
  });

  createEffect(
    on(
      () => [keyword(), props.sessions] as const,
      ([value]) => {
        const seq = ++searchSeq;

        if (!value) {
          setResults(null);
          setSearching(false);
          return;
        }

        setResults(null);
        setSearching(true);
        const timer = window.setTimeout(() => {
          void agentApi
            .searchSessions(value)
            .then((found) => {
              if (seq === searchSeq) {
                setResults(found);
              }
            })
            .catch((error) => {
              if (seq === searchSeq) {
                setResults([]);
                logWarn("agent", `搜索历史会话失败：${getErrorMessage(error)}`);
              }
            })
            .finally(() => {
              if (seq === searchSeq) {
                setSearching(false);
              }
            });
        }, 150);

        onCleanup(() => window.clearTimeout(timer));
      },
    ),
  );

  const copyConversation = async (session: AgentSessionSummary) => {
    try {
      const loaded = await agentApi.getSession(session.id);

      if (!(await writeClipboardText(sessionToMarkdown(loaded)))) {
        throw new Error("复制到剪贴板失败");
      }

      notifyInfo("已复制对话内容");
    } catch (error) {
      const message = getErrorMessage(error);
      logError("agent", `复制对话失败：${message}`);
      notifyError(message);
    }
  };

  onMount(() => {
    const timer = window.setInterval(() => {
      if (!document.hidden) {
        setNow(Date.now());
      }
    }, 30_000);
    onCleanup(() => window.clearInterval(timer));
  });

  return (
    <aside class="flex w-[248px] shrink-0 flex-col border-r border-border bg-card" aria-label="会话侧栏">
      <div class="flex flex-col gap-1 p-2">
        <Button
          variant="ghost"
          class="h-8 w-full justify-start gap-2 px-2.5 text-sm font-normal text-foreground"
          onClick={() => props.onNewTask()}
        >
          <PlusIcon class="h-4 w-4" />
          <span>新建任务</span>
        </Button>
      </div>

      <div class="px-2 pb-2">
        <SearchField
          value={query()}
          onInput={setQuery}
          ariaLabel="搜索历史会话"
          placeholder="搜索历史会话"
          buttonLabel="搜索历史会话"
          compact
        />
      </div>

      <div class="flex items-center justify-between gap-2 px-3 pb-1 pt-1">
        <span class="text-[11px] font-medium text-muted-foreground">
          {showArchived() ? `已归档 ${archivedSessions().length}` : "历史会话"}
        </span>
        <div class="flex items-center gap-0.5">
          <Show when={!showArchived()}>
            <button
              type="button"
              aria-label="导入会话"
              title="导入会话"
              class="flex h-6 w-6 items-center justify-center rounded-[3px] text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40"
              onClick={() => props.onRequestImport()}
            >
              <UploadIcon class="h-3.5 w-3.5" />
            </button>
          </Show>
          <button
            type="button"
            aria-label={showArchived() ? "返回历史会话" : "查看已归档会话"}
            title={showArchived() ? "返回历史会话" : "查看已归档会话"}
            aria-pressed={showArchived()}
            class={cn(
              "flex h-6 items-center gap-1 rounded-[3px] px-1.5 text-[11px] tabular-nums outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/40",
              showArchived()
                ? "bg-accent text-foreground"
                : "text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
            onClick={() => setShowArchived((value) => !value)}
          >
            <ArchiveIcon class="h-3.5 w-3.5" />
            <Show when={archivedSessions().length > 0}>
              <span>{archivedSessions().length}</span>
            </Show>
          </button>
        </div>
      </div>

      <div class="min-h-0 flex-1 overflow-y-auto px-2 pb-2" role="list">
        <For each={visibleSessions()}>
          {(session) => (
            <button
              type="button"
              role="listitem"
              title={session.title || "新会话"}
              class={cn(
                "group flex h-8 w-full items-center gap-2 rounded-[4px] px-2 text-left text-[13px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/40",
                props.activeId === session.id
                  ? "bg-accent text-foreground"
                  : "text-muted-foreground hover:bg-accent/70 hover:text-foreground",
              )}
              onClick={() => props.onOpenSession(session.id)}
              onContextMenu={(event) => {
                event.preventDefault();
                setMenu({ x: event.clientX, y: event.clientY, session });
              }}
            >
              <span class="min-w-0 flex-1 truncate">{session.title || "新会话"}</span>
              <Show when={agentStore.isSending(session.id)}>
                <span
                  class="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-primary"
                  aria-label="生成中"
                />
              </Show>
              <span class="shrink-0 text-[11px] tabular-nums text-muted-foreground">
                {formatRelativeTime(session.updatedAt, now())}
              </span>
            </button>
          )}
        </For>
        <Show
          when={
            visibleSessions().length === 0 &&
            !searching() &&
            (showArchived() || props.sessions.length > 0)
          }
        >
          <div class="flex h-16 items-center justify-center text-xs text-muted-foreground">
            {showArchived() && !keyword() ? "暂无已归档会话" : "无匹配会话"}
          </div>
        </Show>
      </div>

      <Show when={menu()}>
        {(current) => (
          <ContextMenu
            x={current().x}
            y={current().y}
            onClose={() => setMenu(null)}
            items={[
              ...(current().session.archived
                ? []
                : [
                    {
                      label: "重命名",
                      onSelect: () => props.onRequestRename(current().session),
                    },
                  ]),
              {
                label: "复制对话",
                onSelect: () => void copyConversation(current().session),
              },
              {
                label: "导出会话",
                onSelect: () => props.onExport(current().session),
              },
              current().session.archived
                ? {
                    label: "恢复会话",
                    onSelect: () => props.onArchive(current().session, false),
                  }
                : {
                    label: "归档会话",
                    onSelect: () => props.onArchive(current().session, true),
                  },
              {
                label: "打开文件夹",
                onSelect: () => props.onReveal(current().session.id),
              },
              {
                label: "删除对话",
                danger: true,
                onSelect: () => props.onRequestDelete(current().session),
              },
            ]}
          />
        )}
      </Show>
    </aside>
  );
};
