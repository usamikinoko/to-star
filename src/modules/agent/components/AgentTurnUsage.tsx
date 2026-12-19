import { createSignal, onCleanup, Show } from "solid-js";
import { CheckIcon, CopyIcon } from "@/shared/ui/icons/AgentIcons";
import type { AgentMessage } from "../types/agent.types";
import { formatClock, formatCompact, formatDuration, usageTotal } from "../utils/format";

type AgentTurnUsageProps = {
  message: AgentMessage;
};

export const AgentTurnUsage = (props: AgentTurnUsageProps) => {
  const [copied, setCopied] = createSignal(false);
  let timer: number | undefined;

  onCleanup(() => {
    if (timer) {
      window.clearTimeout(timer);
    }
  });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(props.message.text);
      setCopied(true);

      if (timer) {
        window.clearTimeout(timer);
      }

      timer = window.setTimeout(() => setCopied(false), 1400);
    } catch {
      return;
    }
  };

  return (
    <div class="flex flex-wrap items-center gap-2.5 text-[11px] tabular-nums text-muted-foreground">
      <Show when={props.message.text}>
        <button
          type="button"
          aria-label={copied() ? "已复制" : "复制回答"}
          class="inline-flex h-5 w-5 items-center justify-center rounded-[3px] outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40"
          onClick={() => void copy()}
        >
          {copied() ? <CheckIcon class="h-3 w-3" /> : <CopyIcon class="h-3 w-3" />}
        </button>
      </Show>
      <Show when={props.message.usage}>
        <span title="本轮 token 用量">{formatCompact(usageTotal(props.message.usage))} tok</span>
      </Show>
      <Show when={props.message.model}>
        <span class="font-mono">{props.message.model}</span>
      </Show>
      <Show when={props.message.thinkingMs}>
        <span>思考 {formatDuration(props.message.thinkingMs)}</span>
      </Show>
      <Show when={props.message.durationMs}>
        <span>用时 {formatDuration(props.message.durationMs)}</span>
      </Show>
      <Show when={props.message.finishedAt}>
        <span>{formatClock(props.message.finishedAt ?? 0)}</span>
      </Show>
    </div>
  );
};
