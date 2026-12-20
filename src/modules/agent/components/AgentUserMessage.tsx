import { createSignal, Show } from "solid-js";
import { logError } from "@/modules/logging/services/logger";
import { notifyError, notifyInfo } from "@/modules/message/state/messageStore";
import { getErrorMessage } from "@/shared/lib/backend";
import { RefreshCwIcon, RotateCcwIcon } from "@/shared/ui/icons/ActionIcons";
import { agentStore } from "../state/agentStore";
import type { AgentMessage } from "../types/agent.types";
import { formatPromptTime } from "../utils/format";
import { MessageCopyButton } from "./MessageCopyButton";

type AgentUserMessageProps = {
  message: AgentMessage;
  sessionId: string;
  index: number;
};

export const AgentUserMessage = (props: AgentUserMessageProps) => {
  const [undoing, setUndoing] = createSignal(false);
  const busy = () => undoing() || agentStore.isSending(props.sessionId);

  const canRegenerate = () => {
    const loaded = agentStore.session();
    return Boolean(
      !busy() &&
        loaded &&
        loaded.id === props.sessionId &&
        loaded.lastConfig &&
        props.index === loaded.messages.length - 1 &&
        !agentStore.failures()[props.sessionId],
    );
  };

  const regenerate = async () => {
    if (!canRegenerate()) {
      return;
    }

    try {
      await agentStore.regenerate(props.sessionId);
    } catch (error) {
      const message = getErrorMessage(error);
      logError("agent", `重新生成失败：${message}`);
      notifyError(message);
    }
  };

  const undoTurn = async () => {
    if (busy() || !props.sessionId) {
      return;
    }

    setUndoing(true);

    try {
      await agentStore.undoTurn(props.sessionId, props.index);
      notifyInfo("已撤销本轮对话");
    } catch (error) {
      const message = getErrorMessage(error);
      logError("agent", `撤销本轮对话失败：${message}`);
      notifyError(message);
    } finally {
      setUndoing(false);
    }
  };

  return (
    <article class="flex flex-col items-end gap-1.5">
      <div class="max-w-[85%] whitespace-pre-wrap break-words rounded-[4px] bg-primary/10 px-3.5 py-2 text-sm leading-6 text-foreground">
        {props.message.text}
      </div>
      <div class="flex items-center gap-2 text-[11px] tabular-nums text-muted-foreground">
        <MessageCopyButton text={props.message.text} label="复制 Prompt" />
        <button
          type="button"
          aria-label="撤销本轮对话"
          disabled={busy()}
          class="inline-flex h-5 w-5 items-center justify-center rounded-[3px] outline-none transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-40"
          onClick={() => void undoTurn()}
        >
          <RotateCcwIcon class="h-3 w-3" />
        </button>
        <Show when={canRegenerate()}>
          <button
            type="button"
            aria-label="重新生成上一条"
            class="inline-flex h-5 items-center gap-1 rounded-[3px] px-1 outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40"
            onClick={() => void regenerate()}
          >
            <RefreshCwIcon class="h-3 w-3" />
            <span>重新生成</span>
          </button>
        </Show>
        <Show when={props.message.startedAt}>
          <span>{formatPromptTime(props.message.startedAt!)}</span>
        </Show>
      </div>
    </article>
  );
};
