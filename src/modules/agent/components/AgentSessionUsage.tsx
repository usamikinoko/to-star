import { createMemo, Show } from "solid-js";
import { ActivityIcon, CoinsIcon, GaugeIcon, TimerIcon } from "@/shared/ui/icons/AgentIcons";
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

  const context = createMemo(() => {
    for (let index = props.session.messages.length - 1; index >= 0; index -= 1) {
      const info = props.session.messages[index].context;

      if (info) {
        return info;
      }
    }

    return null;
  });

  const contextRatio = () => {
    const info = context();

    if (!info || info.budgetTokens <= 0) {
      return 0;
    }

    return Math.min(100, Math.round((info.estimatedTokens / info.budgetTokens) * 100));
  };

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
        <Show when={context()}>
          {(info) => (
            <>
              <span class="text-muted-foreground/40">|</span>
              <span
                class="inline-flex items-center gap-1.5"
                title={`估算上下文占用 ${info().estimatedTokens} / ${info().budgetTokens} tokens · 策略：${info().strategy === "recent" ? "仅保留最近" : "摘要压缩"} · 已裁剪 ${info().trimmedMessages} 条`}
              >
                <GaugeIcon class="h-3 w-3" />
                <span>上下文</span>
                <span class="relative h-1 w-12 overflow-hidden rounded-full bg-muted">
                  <span
                    class={
                      contextRatio() >= 85
                        ? "absolute inset-y-0 left-0 rounded-full bg-destructive/75"
                        : "absolute inset-y-0 left-0 rounded-full bg-primary/70"
                    }
                    style={{ width: `${contextRatio()}%` }}
                  />
                </span>
                <span>
                  {formatCompact(info().estimatedTokens)}/{formatCompact(info().budgetTokens)}
                </span>
              </span>
            </>
          )}
        </Show>
      </div>
    </Show>
  );
};
