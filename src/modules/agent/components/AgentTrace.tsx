import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import { cn } from "@/shared/lib/utils";
import { BrainIcon } from "@/shared/ui/icons/AgentIcons";
import { ChevronRightIcon } from "@/shared/ui/icons/AppIcons";
import type { AgentStep } from "../types/agent.types";
import { formatDuration } from "../utils/format";

type AgentTraceProps = {
  steps: AgentStep[];
  running?: boolean;
  thinkingMs?: number | null;
};

export const AgentTrace = (props: AgentTraceProps) => {
  const [open, setOpen] = createSignal(false);
  let touched = false;

  createEffect(() => {
    if (!touched) {
      setOpen(Boolean(props.running));
    }
  });

  const thoughts = createMemo(() => props.steps.filter((step) => step.kind === "think"));

  const summary = createMemo(() => {
    const parts = [`${props.steps.length} 步`];

    if (thoughts().length > 0) {
      parts.push(`${thoughts().length} 次思考`);
    }

    if (props.thinkingMs) {
      parts.push(`思考 ${formatDuration(props.thinkingMs)}`);
    }

    return parts.join(" · ");
  });

  const toggle = () => {
    touched = true;
    setOpen((value) => !value);
  };

  return (
    <div class="rounded-[4px] border border-border bg-muted/40">
      <button
        type="button"
        class="flex h-8 w-full items-center gap-2 px-2.5 text-[11.5px] text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40"
        aria-expanded={open()}
        onClick={toggle}
      >
        <ChevronRightIcon
          class={cn("h-3 w-3 shrink-0 transition-transform", open() && "rotate-90")}
        />
        <span class="shrink-0">{props.running ? "思考中" : "思考过程"}</span>
        <span class="text-muted-foreground/50">·</span>
        <span class="truncate">{summary()}</span>
        <Show when={props.running}>
          <span class="ml-auto h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-primary" />
        </Show>
      </button>
      <Show when={open()}>
        <ol class="flex flex-col gap-1.5 border-t border-border px-2.5 py-2">
          <For each={thoughts()}>
            {(step) => (
              <li class="flex flex-col gap-1">
                <div class="flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
                  <BrainIcon class="h-3.5 w-3.5 shrink-0" />
                  <span class="text-foreground/80">{step.title || "思考"}</span>
                  <Show when={step.durationMs}>
                    <span class="ml-auto tabular-nums">
                      {formatDuration(step.durationMs ?? 0)}
                    </span>
                  </Show>
                </div>
                <Show
                  when={step.detail}
                  fallback={
                    <Show when={step.status === "running"}>
                      <p class="pl-5 text-[11px] text-muted-foreground">正在思考…</p>
                    </Show>
                  }
                >
                  <p class="whitespace-pre-wrap break-words pl-5 text-[11.5px] leading-relaxed text-muted-foreground">
                    {step.detail}
                  </p>
                </Show>
              </li>
            )}
          </For>
        </ol>
      </Show>
    </div>
  );
};
