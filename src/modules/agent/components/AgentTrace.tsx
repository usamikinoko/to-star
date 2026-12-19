import { createEffect, createMemo, createSignal, For, on, Show } from "solid-js";
import { cn } from "@/shared/lib/utils";
import { BrainIcon, TerminalIcon, WrenchIcon } from "@/shared/ui/icons/AgentIcons";
import { ChevronRightIcon } from "@/shared/ui/icons/AppIcons";
import type { AgentStep } from "../types/agent.types";
import { formatDuration } from "../utils/format";

type AgentTraceProps = {
  steps: AgentStep[];
  running?: boolean;
};

const statusLabel = (status: AgentStep["status"]) => {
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

    return parts.join(" · ");
  });

  const statusText = (step: AgentStep) => {
    if (step.status === "running") {
      return "进行中";
    }

    if (step.status === "done") {
      if (step.kind === "think") {
        return "";
      }

      return step.durationMs !== undefined && step.durationMs !== null
        ? formatDuration(step.durationMs)
        : "完成";
    }

    return statusLabel(step.status);
  };

  const toggleStep = (id: string) => setActiveId((current) => (current === id ? null : id));

  return (
    <section class="overflow-hidden rounded-[4px] border border-border bg-muted/30">
      <button
        type="button"
        class="flex h-9 w-full items-center gap-2 px-3 text-left text-xs outline-none transition-colors hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40"
        aria-expanded={open()}
        onClick={() => setOpen((value) => !value)}
      >
        <ChevronRightIcon
          class={cn("h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform", open() && "rotate-90")}
        />
        <span class="shrink-0 font-medium text-foreground/85">
          {props.running ? "执行中" : "执行过程"}
        </span>
        <span class="min-w-0 flex-1 truncate text-[10px] text-muted-foreground">{summary()}</span>
        <Show when={props.running}>
          <span class="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-primary" />
        </Show>
      </button>

      <Show when={open()}>
        <ol class="flex flex-col gap-0.5 border-t border-border p-1.5">
          <For each={props.steps}>
            {(step) => {
              const expanded = () => activeId() === step.id;
              const detail = () => step.detail.trim();
              const args = () => toolArgsText(step);
              const isTool = () => step.kind === "tool";

              return (
                <li class="flex flex-col">
                  <button
                    type="button"
                    class="flex min-h-9 w-full items-center gap-2 rounded-[4px] px-2 py-1.5 text-left outline-none transition-colors hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring/40"
                    aria-expanded={expanded()}
                    onClick={() => toggleStep(step.id)}
                  >
                    <ChevronRightIcon
                      class={cn(
                        "h-3 w-3 shrink-0 text-muted-foreground transition-transform",
                        expanded() && "rotate-90",
                      )}
                    />
                    <span class="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[3px] bg-card text-muted-foreground">
                      <Show
                        when={isTool()}
                        fallback={<BrainIcon class="h-3.5 w-3.5" />}
                      >
                        <Show
                          when={step.tool?.name === "run_pwsh"}
                          fallback={<WrenchIcon class="h-3.5 w-3.5" />}
                        >
                          <TerminalIcon class="h-3.5 w-3.5" />
                        </Show>
                      </Show>
                    </span>
                    <span class="min-w-0 flex-1 truncate text-xs text-foreground">
                      {step.title || (isTool() ? "工具调用" : "思考")}
                    </span>
                    <Show when={isTool() && step.tool?.name}>
                      <span class="hidden shrink-0 text-[10px] text-muted-foreground sm:inline">
                        {step.tool?.name}
                      </span>
                    </Show>
                    <Show when={statusText(step)}>
                      <span
                        class={cn(
                          "w-12 shrink-0 text-right text-[10px] tabular-nums text-muted-foreground",
                          step.status === "error" && "text-destructive",
                        )}
                      >
                        {statusText(step)}
                      </span>
                    </Show>
                  </button>

                  <Show when={expanded()}>
                    <div class="ml-7 mr-1 mb-1.5 flex flex-col gap-3 rounded-[4px] border border-border bg-card px-3 py-2.5">
                      <Show when={args()}>
                        <div class="flex flex-col gap-1.5">
                          <span class="text-[10px] font-medium text-muted-foreground">参数</span>
                          <pre class="overflow-x-auto whitespace-pre-wrap break-all rounded-[4px] bg-muted/60 px-3 py-2 font-mono text-[10px] leading-4 text-foreground/80">
                            {args()}
                          </pre>
                        </div>
                      </Show>
                      <Show
                        when={detail()}
                        fallback={
                          <Show when={step.status === "running"}>
                            <p class="text-xs leading-5 text-muted-foreground">
                              {isTool() ? "正在执行工具…" : "正在思考…"}
                            </p>
                          </Show>
                        }
                      >
                        <div class="flex flex-col gap-1.5">
                          <span class="text-[10px] font-medium text-muted-foreground">
                            {isTool() ? "输出" : "思考内容"}
                          </span>
                          <Show
                            when={isTool()}
                            fallback={
                              <p
                                class={cn(
                                  "whitespace-pre-wrap break-words text-xs leading-5",
                                  step.status === "error"
                                    ? "text-destructive"
                                    : "text-foreground/80",
                                )}
                              >
                                {detail()}
                              </p>
                            }
                          >
                            <pre
                              class={cn(
                                "overflow-x-auto whitespace-pre-wrap break-words rounded-[4px] bg-muted/60 px-3 py-2 font-mono text-[10px] leading-4",
                                step.status === "error"
                                  ? "text-destructive"
                                  : "text-foreground/80",
                              )}
                            >
                              {detail()}
                            </pre>
                          </Show>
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
    </section>
  );
};
