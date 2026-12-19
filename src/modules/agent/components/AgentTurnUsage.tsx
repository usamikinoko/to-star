import { createSignal, onCleanup, Show } from "solid-js";
import { FloatingCard, type FloatingAnchor } from "@/shared/ui/floating-card";
import { CheckIcon, CopyIcon, GaugeIcon } from "@/shared/ui/icons/AgentIcons";
import type { AgentMessage } from "../types/agent.types";
import { formatClock, formatCompact, formatDuration, usageTotal } from "../utils/format";

type AgentTurnUsageProps = {
  message: AgentMessage;
};

const cacheRatio = (input: number, cached: number) => {
  const total = input + cached;
  return total > 0 ? `${Math.round((cached / total) * 100)}%` : "0%";
};

export const AgentTurnUsage = (props: AgentTurnUsageProps) => {
  const [copied, setCopied] = createSignal(false);
  const [anchor, setAnchor] = createSignal<FloatingAnchor | null>(null);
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
