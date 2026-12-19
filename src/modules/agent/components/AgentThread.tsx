import { createEffect, createMemo, createSignal, For, on, onCleanup, Show } from "solid-js";
import { tabStore } from "@/modules/tabs/state/tabStore";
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
  const liveSteps = createMemo(() => activeLive()?.steps ?? []);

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
          });
        } else {
          stick = true;
          queueMicrotask(() => {
            if (viewport) {
              viewport.scrollTop = viewport.scrollHeight;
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
    void live?.text;
    void live?.steps;

    if (viewport && stick) {
      viewport.scrollTop = viewport.scrollHeight;
    }
  });

  const onScroll = () => {
    if (!viewport) {
      return;
    }

    stick = viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight < 64;
    tabStore.recordViewport(viewport.scrollTop);
  };

  return (
    <div ref={viewport} onScroll={onScroll} class="min-h-0 flex-1 overflow-y-auto">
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
            <article class="flex flex-col gap-2">
              <Show when={liveSteps().length > 0}>
                <AgentTrace steps={liveSteps()} running />
              </Show>
              <Show
                when={live().text}
                fallback={
                  <p class="flex items-center gap-2 text-[10px] text-muted-foreground">
                    <span>{liveSteps().length > 0 ? "正在执行" : "正在思考"}</span>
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
                }
              >
                <AgentMarkdown source={live().text} />
              </Show>
            </article>
          )}
        </Show>

        <Show when={activeId() && agentStore.failures()[activeId()!] && !activeLive()}>
          <p class="text-sm leading-6 text-destructive">
            {agentStore.failures()[activeId()!]}
          </p>
        </Show>
      </div>
    </div>
  );
};
