import { createSignal, Show } from "solid-js";
import { observabilityConfig } from "@/modules/preferences/state/preferencesStore";
import { calculateCost, formatCost } from "@/modules/observability/utils/cost";
import { FloatingCard, type FloatingAnchor } from "@/shared/ui/floating-card";
import { RefreshCwIcon } from "@/shared/ui/icons/ActionIcons";
import { GaugeIcon } from "@/shared/ui/icons/AgentIcons";
import type { AgentMessage } from "../types/agent.types";
import { formatClock, formatCompact, formatDuration, usageTotal } from "../utils/format";
import { MessageCopyButton } from "./MessageCopyButton";

type AgentTurnUsageProps = {
  message: AgentMessage;
  onRegenerate?: () => void;
};

const cacheRatio = (input: number, cached: number) => {
  const total = input + cached;
  return total > 0 ? `${Math.round((cached / total) * 100)}%` : "0%";
};

export const AgentTurnUsage = (props: AgentTurnUsageProps) => {
  const [anchor, setAnchor] = createSignal<FloatingAnchor | null>(null);
  const traceCount = () => props.message.trace?.length ?? 0;
  const cost = () => calculateCost(props.message.usage, observabilityConfig());

  const toggleUsage = (event: MouseEvent) => {
    const el = event.currentTarget as HTMLElement;

    if (anchor()?.el === el) {
      setAnchor(null);
      return;
    }

    setAnchor({ el, rect: el.getBoundingClientRect() });
  };

  return (
    <div class="flex flex-wrap items-center gap-2.5 text-[11px] tabular-nums text-muted-foreground">
      <Show when={props.message.text}>
        <MessageCopyButton text={props.message.text} label="复制回答" />
      </Show>
      <Show when={props.onRegenerate}>
        <button
          type="button"
          aria-label="重新生成回答"
          class="inline-flex h-5 w-5 items-center justify-center rounded-[3px] outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40"
          onClick={() => props.onRegenerate?.()}
        >
          <RefreshCwIcon class="h-3 w-3" />
        </button>
      </Show>
      <Show when={props.message.usage}>
        {(usage) => (
          <button
            type="button"
            aria-label="查看本轮 Token 用量"
            aria-expanded={Boolean(anchor())}
            class="inline-flex h-5 items-center gap-1 rounded-[3px] px-1.5 outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40"
            onClick={toggleUsage}
          >
            <GaugeIcon class="h-3 w-3" />
            <span>{formatCompact(usageTotal(usage()))} tok</span>
          </button>
        )}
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
      <Show when={anchor() && props.message.usage}>
        <FloatingCard anchor={anchor()!} width={252} onClose={() => setAnchor(null)}>
          <div class="px-3 pb-2 pt-2.5 text-[11.5px] font-medium text-foreground">
            本轮 Token 用量
          </div>
          <dl class="flex flex-col gap-1.5 px-3 pb-3 text-[11px] text-muted-foreground">
            <Show when={props.message.context}>
              {(context) => (
                <div class="flex flex-col gap-1.5 border-b border-border/70 pb-1.5">
                  <div class="flex items-center justify-between gap-6">
                    <dt>上下文估算</dt>
                    <dd class="tabular-nums text-foreground/85">
                      {formatCompact(context().estimatedTokens)} /{" "}
                      {formatCompact(context().budgetTokens)}
                    </dd>
                  </div>
                  <div class="flex items-center justify-between gap-6">
                    <dt>历史裁剪</dt>
                    <dd class="tabular-nums text-foreground/85">
                      {context().trimmedMessages > 0 ? `${context().trimmedMessages} 条` : "无"}
                      {" · "}
                      {context().strategy === "recent" ? "仅保留最近" : "摘要压缩"}
                    </dd>
                  </div>
                </div>
              )}
            </Show>
            <div class="flex items-center justify-between gap-6">
              <dt>输入（未缓存）</dt>
              <dd class="tabular-nums text-foreground/85">
                {props.message.usage!.input.toLocaleString("en-US")}
              </dd>
            </div>
            <div class="flex items-center justify-between gap-6">
              <dt>缓存命中比例</dt>
              <dd class="tabular-nums text-foreground/85">
                {cacheRatio(props.message.usage!.input, props.message.usage!.cacheRead)}
              </dd>
            </div>
            <div class="flex items-center justify-between gap-6">
              <dt>缓存命中</dt>
              <dd class="tabular-nums text-foreground/85">
                {props.message.usage!.cacheRead.toLocaleString("en-US")}
              </dd>
            </div>
            <div class="flex items-center justify-between gap-6">
              <dt>输出</dt>
              <dd class="tabular-nums text-foreground/85">
                {props.message.usage!.output.toLocaleString("en-US")}
              </dd>
            </div>
            <Show when={traceCount() > 0}>
              <div class="flex items-center justify-between gap-6">
                <dt>模型调用</dt>
                <dd class="tabular-nums text-foreground/85">{traceCount()} 次</dd>
              </div>
            </Show>
            <div class="flex items-center justify-between gap-6">
              <dt>估算成本</dt>
              <dd class="tabular-nums text-foreground/85">
                {formatCost(cost(), observabilityConfig().currency)}
              </dd>
            </div>
            <div class="mt-0.5 flex items-center justify-between gap-6 border-t border-border pt-1.5 text-foreground">
              <dt>合计</dt>
              <dd class="tabular-nums">{usageTotal(props.message.usage).toLocaleString("en-US")}</dd>
            </div>
          </dl>
        </FloatingCard>
      </Show>
    </div>
  );
};
