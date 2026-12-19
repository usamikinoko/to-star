import { Show } from "solid-js";
import type { AgentMessage } from "../types/agent.types";
import { AgentMarkdown } from "./AgentMarkdown";
import { AgentTrace } from "./AgentTrace";
import { AgentTurnUsage } from "./AgentTurnUsage";

type AgentMessageItemProps = {
  message: AgentMessage;
};

export const AgentMessageItem = (props: AgentMessageItemProps) => (
  <Show
    when={props.message.role === "user"}
    fallback={
      <article class="flex flex-col gap-2">
        <Show when={props.message.steps && props.message.steps.length > 0}>
          <AgentTrace
            steps={props.message.steps ?? []}
            thinkingMs={props.message.thinkingMs}
          />
        </Show>
        <Show when={props.message.text}>
          <AgentMarkdown source={props.message.text} />
        </Show>
        <Show when={props.message.stopped}>
          <p class="text-[11px] text-muted-foreground">已停止生成</p>
        </Show>
        <AgentTurnUsage message={props.message} />
      </article>
    }
  >
    <div class="flex justify-end">
      <div class="max-w-[85%] whitespace-pre-wrap break-words rounded-[4px] bg-primary/10 px-3.5 py-2 text-sm leading-6 text-foreground">
        {props.message.text}
      </div>
    </div>
  </Show>
);
