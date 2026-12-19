import { createSignal, For, onCleanup, onMount, Show } from "solid-js";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { ContextMenu } from "@/shared/ui/context-menu";
import { PlusIcon } from "@/shared/ui/icons/ActionIcons";
import { agentStore } from "../state/agentStore";
import type { AgentSessionSummary } from "../types/agent.types";
import { formatRelativeTime } from "../utils/format";

type AgentSidebarProps = {
  activeId: string | null;
  sessions: AgentSessionSummary[];
  onNewTask: () => void;
  onOpenSession: (id: string) => void;
  onReveal: (id: string) => void;
  onRequestRename: (session: AgentSessionSummary) => void;
  onRequestDelete: (session: AgentSessionSummary) => void;
};

type MenuState = {
  x: number;
  y: number;
  session: AgentSessionSummary;
};

export const AgentSidebar = (props: AgentSidebarProps) => {
  const [now, setNow] = createSignal(Date.now());
  const [menu, setMenu] = createSignal<MenuState | null>(null);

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

      <div class="px-3 pb-1 pt-1 text-[11px] font-medium text-muted-foreground">
        历史会话
      </div>

      <div class="min-h-0 flex-1 overflow-y-auto px-2 pb-2" role="list">
        <For each={props.sessions}>
          {(session) => (
            <button
              type="button"
              role="listitem"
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
      </div>

      <Show when={menu()}>
        {(current) => (
          <ContextMenu
            x={current().x}
            y={current().y}
            onClose={() => setMenu(null)}
            items={[
              {
                label: "重命名",
                onSelect: () => props.onRequestRename(current().session),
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
