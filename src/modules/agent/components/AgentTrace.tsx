import { createEffect, createMemo, createSignal, For, on, Show } from "solid-js";
import { cn } from "@/shared/lib/utils";
import { BrainIcon, TerminalIcon, WrenchIcon } from "@/shared/ui/icons/AgentIcons";
import { ChevronRightIcon } from "@/shared/ui/icons/AppIcons";
import type { AgentStep } from "../types/agent.types";
import { formatDuration } from "../utils/format";

type AgentTraceProps = {
  steps: AgentStep[];
  running?: boolean;
  thinkingMs?: number | null;
};

const statusLabel = (status: AgentStep["status"]) => {
  if (status === "running") {
    return "进行中";
  }

  if (status === "error") {
    return "失败";
  }

  if (status === "aborted") {
    return "已中断";
  }

  return "完成";
};

const toolArgsText = (step: AgentStep) => {
  const args = step.tool?.args;
  return args && Object.keys(args).length > 0 ? JSON.stringify(args, null, 2) : "";
};

export const AgentTrace = (props: AgentTraceProps) => {
  const [open, setOpen] = createSignal(Boolean(props.running));
  const [activeId, setActiveId] = createSignal<string | null>(null);

  createEffect(
    on(
      () => Boolean(props.running),
      (running, previous) => {
        if (running) {
          setOpen(true);
        } else if (previous) {
          setOpen(false);
          setActiveId(null);
        }
      },
      { defer: true },
    ),
  );

  const counts = createMemo(() => ({
    think: props.steps.filter((step) => step.kind === "think").length,
    tool: props.steps.filter((step) => step.kind === "tool").length,
    error: props.steps.filter((step) => step.status === "error").length,
  }));

  const summary = createMemo(() => {
    const parts = [`${props.steps.length} 步`];

    if (counts().think > 0) {
      parts.push(`${counts().think} 次思考`);
    }

    if (counts().tool > 0) {
      parts.push(`${counts().tool} 次工具`);
    }

    if (counts().error > 0) {
      parts.push(`${counts().error} 次失败`);
    }

    if (props.thinkingMs) {
      parts.push(`思考 ${formatDuration(props.thinkingMs)}`);
    }

    return parts.join(" · ");
  });

  const toggleStep = (id: string) => setActiveId((current) => (current === id ? null : id));

  return (
    <div class="rounded-[4px] border border-border bg-muted/40">
      <button
        type="button"
        class="flex h-8 w-full items-center gap-2 px-2.5 text-[11.5px] text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40"
        aria-expanded={open()}
        onClick={() => setOpen((value) => !value)}
      >
        <ChevronRightIcon
          class={cn("h-3 w-3 shrink-0 transition-transform", open() && "rotate-90")}
        />
        <span class="shrink-0">{props.running ? "执行中" : "执行过程"}</span>
        <span class="text-muted-foreground/50">·</span>
        <span class="truncate">{summary()}</span>
        <Show when={props.running}>
          <span class="ml-auto h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-primary" />
        </Show>
      </button>

      <Show when={open()}>
        <ol class="flex flex-col border-t border-border px-1.5 py-1.5">
          <For each={props.steps}>
            {(step) => {
              const expanded = () => activeId() === step.id;
              const detail = () => step.detail.trim();
              const args = () => toolArgsText(step);

              return (
                <li class="flex flex-col">
                  <button
                    type="button"
                    class="flex min-h-7 items-center gap-1.5 rounded-[3px] px-1.5 py-1 text-left outline-none transition-colors hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring/40"
                    aria-expanded={expanded()}
                    onClick={() => toggleStep(step.id)}
                  >
                    <ChevronRightIcon
                      class={cn(
                        "h-2.5 w-2.5 shrink-0 text-muted-foreground/70 transition-transform",
                        expanded() && "rotate-90",
                      )}
                    />
                    <Show
                      when={step.kind === "tool"}
                      fallback={<BrainIcon class="h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
                    >
                      <Show
                        when={step.tool?.name === "run_pwsh"}
                        fallback={<WrenchIcon class="h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
                      >
                        <TerminalIcon class="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                      </Show>
                    </Show>
                    <span class="min-w-0 flex-1 truncate text-[11.5px] text-foreground/85">
                      {step.title || (step.kind === "tool" ? "工具调用" : "思考")}
                    </span>
                    <Show when={step.kind === "tool" && step.tool?.name}>
                      <code class="shrink-0 text-[10px] text-muted-foreground">
                        {step.tool?.name}
                      </code>
                    </Show>
                    <Show when={step.status !== "done" || step.durationMs}>
                      <span
                        class={cn(
                          "shrink-0 text-[10.5px] tabular-nums text-muted-foreground",
                          step.status === "error" && "text-destructive",
                        )}
                      >
                        {step.status === "running"
                          ? "进行中"
                          : step.status === "done"
                            ? formatDuration(step.durationMs ?? 0)
                            : statusLabel(step.status)}
                      </span>
                    </Show>
                  </button>

                  <Show when={expanded()}>
                    <div class="ml-6 mr-1.5 mb-1.5 flex flex-col gap-1.5 rounded-[3px] border border-border bg-card px-2.5 py-2">
                      <Show when={args()}>
                        <div class="flex flex-col gap-1">
                          <span class="text-[10px] font-medium text-muted-foreground">参数</span>
                          <pre class="overflow-x-auto whitespace-pre-wrap break-all rounded-[3px] bg-muted/60 px-2 py-1.5 font-mono text-[10.5px] leading-relaxed text-foreground/80">
                            {args()}
                          </pre>
                        </div>
                      </Show>
                      <Show
                        when={detail()}
                        fallback={
                          <Show when={step.status === "running"}>
                            <p class="text-[11px] text-muted-foreground">
                              {step.kind === "tool" ? "正在执行工具…" : "正在思考…"}
                            </p>
                          </Show>
                        }
                      >
                        <div class="flex flex-col gap-1">
                          <span class="text-[10px] font-medium text-muted-foreground">
                            {step.kind === "tool" ? "输出" : "思考内容"}
                          </span>
                          <p
                            class={cn(
                              "whitespace-pre-wrap break-words text-[11.5px] leading-relaxed",
                              step.status === "error" ? "text-destructive" : "text-muted-foreground",
                            )}
                          >
                            {detail()}
                          </p>
                        </div>
                      </Show>
                    </div>
                  </Show>
                </li>
              );
            }}
          </For>
        </ol>
      </Show>
    </div>
  );
};
