import { For, Show } from "solid-js";
import { logError } from "@/modules/logging/services/logger";
import { notifyError } from "@/modules/message/state/messageStore";
import { getErrorMessage } from "@/shared/lib/backend";
import { agentStore } from "../state/agentStore";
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

export const AgentMessageItem = (props: AgentMessageItemProps) => {
  const canRegenerate = () => {
    const loaded = agentStore.session();

    return Boolean(
      loaded &&
        loaded.id === props.sessionId &&
        loaded.lastConfig &&
        props.index === loaded.messages.length - 1 &&
        !agentStore.isSending(props.sessionId),
    );
  };

  const regenerate = async () => {
    try {
      await agentStore.regenerate(props.sessionId);
    } catch (error) {
      const message = getErrorMessage(error);
      logError("agent", `重新生成失败：${message}`);
      notifyError(message);
    }
  };

  return (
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
          <AgentTurnUsage
            message={props.message}
            onRegenerate={canRegenerate() ? () => void regenerate() : undefined}
          />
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
};
