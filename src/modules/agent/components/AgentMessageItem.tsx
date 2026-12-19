import { For, Show } from "solid-js";
import type { AgentMessage } from "../types/agent.types";
import { AgentMarkdown } from "./AgentMarkdown";
import { AgentTrace } from "./AgentTrace";
import { AgentTurnUsage } from "./AgentTurnUsage";
import { AgentUserMessage } from "./AgentUserMessage";

type AgentMessageItemProps = {
  message: AgentMessage;
  sessionId: string;
  index: number;
};

export const AgentMessageItem = (props: AgentMessageItemProps) => (
  <Show
    when={props.message.role === "user"}
    fallback={
      <article class="flex flex-col gap-2">
        <Show
          when={props.message.segments && props.message.segments.length > 0}
          fallback={
            <>
              <Show when={props.message.steps && props.message.steps.length > 0}>
                <AgentTrace steps={props.message.steps ?? []} />
              </Show>
              <Show when={props.message.text}>
                <AgentMarkdown source={props.message.text} />
              </Show>
            </>
          }
        >
          <For each={props.message.segments ?? []}>
            {(segment) => (
              <div class="flex flex-col gap-2">
                <Show when={segment.steps.length > 0}>
                  <AgentTrace steps={segment.steps} />
                </Show>
                <Show when={segment.text.trim()}>
                  <AgentMarkdown source={segment.text} />
                </Show>
              </div>
            )}
          </For>
        </Show>
        <Show when={props.message.stopped}>
          <p class="text-[11px] text-muted-foreground">已停止生成</p>
        </Show>
        <AgentTurnUsage message={props.message} />
      </article>
    }
  >
    <AgentUserMessage
      message={props.message}
      sessionId={props.sessionId}
      index={props.index}
    />
  </Show>
);
