import { createMemo, Show } from "solid-js";
import { ActivityIcon, CoinsIcon, TimerIcon } from "@/shared/ui/icons/AgentIcons";
import type { AgentSession } from "../types/agent.types";
import { formatCompact, formatDuration, usageTotal } from "../utils/format";

type AgentSessionUsageProps = {
  session: AgentSession;
};

export const AgentSessionUsage = (props: AgentSessionUsageProps) => {
  const stats = createMemo(() => {
    let turns = 0;
    let tokens = 0;
    let ms = 0;

    for (const message of props.session.messages) {
      if (message.role !== "assistant") {
        continue;
      }

      turns += 1;
      tokens += usageTotal(message.usage);
      ms += message.durationMs ?? 0;
    }

    return { turns, tokens, ms };
  });

  return (
    <Show when={stats().turns > 0}>
      <div class="flex flex-wrap items-center justify-center gap-2 text-[11px] tabular-nums text-muted-foreground">
        <span class="inline-flex items-center gap-1">
          <ActivityIcon class="h-3 w-3" />
          {stats().turns} 轮
        </span>
        <span class="text-muted-foreground/40">|</span>
        <span class="inline-flex items-center gap-1">
          <CoinsIcon class="h-3 w-3" />
          {formatCompact(stats().tokens)} tokens
        </span>
        <span class="text-muted-foreground/40">|</span>
        <span class="inline-flex items-center gap-1">
          <TimerIcon class="h-3 w-3" />
          {formatDuration(stats().ms)}
        </span>
      </div>
    </Show>
  );
};
