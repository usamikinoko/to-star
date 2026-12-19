import { createEffect, createMemo, createSignal, For, on, onCleanup, Show } from "solid-js";
import { agentStore } from "../state/agentStore";
import type { AgentStep } from "../types/agent.types";
import { AgentMarkdown } from "./AgentMarkdown";
import { AgentMessageItem } from "./AgentMessageItem";
import { AgentTrace } from "./AgentTrace";

const dots = [0, 120, 240];

export const AgentThread = () => {
  let viewport: HTMLDivElement | undefined;
  let stick = true;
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

  const liveSteps = createMemo<AgentStep[]>(() => {
    const live = activeLive();

    if (!live?.thinking) {
      return [];
    }

    return [
      {
        id: "live-think",
        kind: "think",
        title: "思考",
        detail: live.thinking,
        status: "running",
        startedAt: live.startedAt,
      },
    ];
  });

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
    on(activeId, () => {
      stick = true;
    }),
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
    void live?.thinking;

    if (viewport && stick) {
      viewport.scrollTop = viewport.scrollHeight;
    }
  });

  const onScroll = () => {
    if (!viewport) {
      return;
    }

    stick = viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight < 64;
  };

  return (
    <div ref={viewport} onScroll={onScroll} class="min-h-0 flex-1 overflow-y-auto">
      <div class="mx-auto flex w-full max-w-[980px] flex-col gap-5 px-6 py-6">
        <For each={activeSession()?.messages ?? []}>
          {(message) => <AgentMessageItem message={message} />}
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
                  <p class="flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
                    <Show when={liveSteps().length === 0}>正在思考</Show>
                    <span class="tabular-nums">{elapsed().toFixed(1)}s</span>
                    <span class="flex gap-0.5" aria-hidden="true">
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
