import { createEffect, createMemo, createSignal, For, on, onCleanup, Show } from "solid-js";
import { logError } from "@/modules/logging/services/logger";
import { notifyError } from "@/modules/message/state/messageStore";
import { tabStore } from "@/modules/tabs/state/tabStore";
import { getErrorMessage } from "@/shared/lib/backend";
import { ChevronDownIcon } from "@/shared/ui/icons/AppIcons";
import { RotateCcwIcon } from "@/shared/ui/icons/ActionIcons";
import { agentStore } from "../state/agentStore";
import { AgentMarkdown } from "./AgentMarkdown";
import { AgentMessageItem } from "./AgentMessageItem";
import { AgentTrace } from "./AgentTrace";

const dots = [0, 120, 240];

export const AgentThread = () => {
  let viewport: HTMLDivElement | undefined;
  let stick = true;
  let restoredKey = "";
  const [now, setNow] = createSignal(Date.now());
  const [awayFromBottom, setAwayFromBottom] = createSignal(false);

  const syncAwayFromBottom = () => {
    if (!viewport) {
      return;
    }

    setAwayFromBottom(viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight > 180);
  };

  const activeId = () => agentStore.activeId();
  const activeSession = createMemo(() => {
    const loaded = agentStore.session();
    return loaded && loaded.id === activeId() ? loaded : null;
  });
  const activeLive = createMemo(() => {
    const id = activeId();
    return id ? agentStore.live()[id] : undefined;
  });
  const liveStart = createMemo(() => activeLive()?.startedAt ?? null);

  const liveWaiting = () => {
    const live = activeLive();

    if (!live) {
      return false;
    }

    const last = live.segments[live.segments.length - 1];
    return !last || (!last.text && last.steps.length === 0);
  };

  const elapsed = () => {
    const live = activeLive();
    return live ? Math.max(now() - live.startedAt, 0) / 1000 : 0;
  };

  createEffect(() => {
    if (liveStart() === null) {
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

  createEffect(
    on(
      () => {
        const tab = tabStore.activeTab();
        const session = activeSession();
        return `${tabStore.activeTabId()}:${tab?.path ?? ""}:${session?.id ?? ""}:${activeId() ?? ""}`;
      },
      () => {
        if (!viewport) {
          return;
        }

        const session = activeSession();
        const id = activeId();
        const tab = tabStore.activeTab();

        if (!session || !id || session.id !== id || !tab) {
          return;
        }

        const key = `${tab.id}:${tab.path}:${session.id}`;

        if (restoredKey === key) {
          return;
        }

        restoredKey = key;
        const saved = tabStore.savedViewport(tab.id);

        if (saved !== null) {
          stick = false;
          queueMicrotask(() => {
            if (!viewport) {
              return;
            }

            viewport.scrollTop = saved;
            stick = viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight < 64;
            syncAwayFromBottom();
          });
        } else {
          stick = true;
          queueMicrotask(() => {
            if (viewport) {
              viewport.scrollTop = viewport.scrollHeight;
              syncAwayFromBottom();
            }
          });
        }
      },
    ),
  );

  createEffect(
    on(liveStart, (started) => {
      if (started) {
        stick = true;
      }
    }),
  );

  createEffect(() => {
    const session = activeSession();
    const live = activeLive();
    void activeId();
    void session?.messages.length;
    void live?.segments;

    if (viewport && stick) {
      viewport.scrollTop = viewport.scrollHeight;
      setAwayFromBottom(false);
    }
  });

  const onScroll = () => {
    if (!viewport) {
      return;
    }

    stick = viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight < 64;
    tabStore.recordViewport(viewport.scrollTop);
    syncAwayFromBottom();
  };

  const scrollToBottom = () => {
    if (!viewport) {
      return;
    }

    stick = true;
    viewport.scrollTop = viewport.scrollHeight;
    setAwayFromBottom(false);
    tabStore.recordViewport(viewport.scrollTop);
  };

  const canRetry = () => {
    const loaded = activeSession();
    const id = activeId();
    return Boolean(
      id &&
        (agentStore.hasRetry(id) ||
          (loaded?.lastConfig && loaded.messages.some((message) => message.role === "user"))),
    );
  };

  const retryLast = async () => {
    const id = activeId();

    if (!id) {
      return;
    }

    try {
      await agentStore.retryFailed(id);
    } catch (error) {
      const message = getErrorMessage(error);
      logError("agent", `重试上一轮失败：${message}`);
      notifyError(message);
    }
  };

  return (
    <div class="relative min-h-0 flex-1 overflow-hidden">
      <div ref={viewport} onScroll={onScroll} class="h-full overflow-y-auto">
        <div class="mx-auto flex w-full max-w-[980px] flex-col gap-5 px-6 py-6">
        <For each={activeSession()?.messages ?? []}>
          {(message, index) => (
            <AgentMessageItem
              message={message}
              sessionId={activeId() ?? ""}
              index={index()}
            />
          )}
        </For>

        <Show when={activeLive()}>
          {(live) => (
            <article class="flex flex-col gap-3">
              <For each={live().segments}>
                {(segment, index) => (
                  <div class="flex flex-col gap-2">
                    <Show when={segment.steps.length > 0}>
                      <AgentTrace
                        steps={segment.steps}
                        running={index() === live().segments.length - 1}
                      />
                    </Show>
                    <Show when={segment.text}>
                      <AgentMarkdown source={segment.text} />
                    </Show>
                  </div>
                )}
              </For>
              <Show when={live().notice}>
                {(notice) => (
                  <p class="flex items-center gap-2 text-[10px] text-muted-foreground">
                    <span class="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-destructive/70" />
                    <span class="min-w-0 truncate">{notice()}</span>
                  </p>
                )}
              </Show>
              <Show when={liveWaiting() && !live().notice}>
                <p class="flex items-center gap-2 text-[10px] text-muted-foreground">
                  <span>正在思考</span>
                  <span class="tabular-nums">{elapsed().toFixed(1)}s</span>
                  <span class="flex gap-1" aria-hidden="true">
                    <For each={dots}>
                      {(delay) => (
                        <span
                          class="h-1 w-1 animate-bounce rounded-full bg-current"
                          style={{ "animation-delay": `${delay}ms` }}
                        />
                      )}
                    </For>
                  </span>
                </p>
              </Show>
            </article>
          )}
        </Show>

        <Show when={activeId() && agentStore.failures()[activeId()!] && !activeLive()}>
          <div class="flex flex-col items-start gap-1.5">
            <p class="text-sm leading-6 text-destructive">
              {agentStore.failures()[activeId()!]}
            </p>
            <Show when={canRetry()}>
              <button
                type="button"
                class="inline-flex h-6 items-center gap-1 rounded-[3px] border border-border px-2 text-[11px] text-foreground outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/40"
                onClick={() => void retryLast()}
              >
                <RotateCcwIcon class="h-3 w-3" />
                <span>重试</span>
              </button>
            </Show>
          </div>
        </Show>
        </div>
      </div>
      <Show when={awayFromBottom()}>
        <button
          type="button"
          aria-label="滚动到底部"
          class="absolute bottom-3 right-4 inline-flex h-7 w-7 items-center justify-center rounded-full border border-border bg-card text-muted-foreground shadow-floating outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40"
          onClick={scrollToBottom}
        >
          <ChevronDownIcon class="h-3.5 w-3.5" />
        </button>
      </Show>
    </div>
  );
};
