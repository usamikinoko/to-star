import { Dynamic } from "solid-js/web";
import { cn } from "@/shared/lib/utils";
import {
  BotIcon,
  BrainIcon,
  TerminalIcon,
  WrenchIcon,
} from "@/shared/ui/icons/AgentIcons";
import { ChevronRightIcon, SearchIcon } from "@/shared/ui/icons/AppIcons";
import { Show } from "solid-js";
import type { AgentStep } from "../types/agent.types";
import { formatDuration } from "../utils/format";

const statusLabel = (status: AgentStep["status"]) => {
  if (status === "error") {
    return "失败";
  }

  if (status === "aborted") {
    return "已中断";
  }

  return "完成";
};

export const stepStatusText = (step: AgentStep) => {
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

const toolArgsText = (step: AgentStep) => {
  const args = step.tool?.args;
  return args && Object.keys(args).length > 0 ? JSON.stringify(args, null, 2) : "";
};

const iconOf = (step: AgentStep) => {
  if (step.kind !== "tool") {
    return BrainIcon;
  }

  if (step.tool?.name === "run_pwsh") {
    return TerminalIcon;
  }

  if (step.tool?.name === "web_search") {
    return SearchIcon;
  }

  if (step.tool?.name === "spawn_subagent") {
    return BotIcon;
  }

  return WrenchIcon;
};

type AgentTraceStepProps = {
  step: AgentStep;
  expanded: boolean;
  onToggle: () => void;
};

export const AgentTraceStep = (props: AgentTraceStepProps) => {
  const detail = () => props.step.detail.trim();
  const args = () => toolArgsText(props.step);
  const isTool = () => props.step.kind === "tool";
  const status = () => stepStatusText(props.step);

  return (
    <div class="flex flex-col">
      <button
        type="button"
        class="flex min-h-8 w-full items-center gap-1.5 rounded-[4px] px-1.5 py-1 text-left outline-none transition-colors hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring/40"
        aria-expanded={props.expanded}
        onClick={props.onToggle}
      >
        <ChevronRightIcon
          class={cn(
            "h-2.5 w-2.5 shrink-0 text-muted-foreground transition-transform",
            props.expanded && "rotate-90",
          )}
        />
        <span class="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[2px] bg-muted text-muted-foreground">
          <Dynamic component={iconOf(props.step)} class="h-3 w-3" />
        </span>
        <span class="min-w-0 flex-1 truncate text-[11px] leading-4 text-foreground">
          {props.step.title || (isTool() ? "工具调用" : "思考")}
        </span>
        <Show when={isTool() && props.step.tool?.name && props.step.tool?.name !== "spawn_subagent"}>
          <span class="hidden shrink-0 text-[10px] text-muted-foreground sm:inline">
            {props.step.tool?.name}
          </span>
        </Show>
        <Show when={status()}>
          <span
            class={cn(
              "w-11 shrink-0 text-right text-[10px] tabular-nums text-muted-foreground",
              props.step.status === "error" && "text-destructive",
            )}
          >
            {status()}
          </span>
        </Show>
      </button>

      <Show when={props.expanded}>
        <div class="ml-6 mr-1 mb-1 flex max-h-[480px] flex-col gap-2 overflow-y-auto overscroll-contain rounded-[4px] border border-border bg-card px-2.5 py-2">
          <Show when={args()}>
            <div class="flex flex-col gap-1">
              <span class="text-[10px] font-medium text-muted-foreground">参数</span>
              <pre class="overflow-x-auto whitespace-pre-wrap break-all rounded-[4px] bg-muted/60 px-2 py-1.5 font-mono text-[10px] leading-4 text-foreground/80">
                {args()}
              </pre>
            </div>
          </Show>
          <Show
            when={detail()}
            fallback={
              <Show when={props.step.status === "running"}>
                <p class="text-[11px] leading-5 text-muted-foreground">
                  {isTool() ? "正在执行工具…" : "正在思考…"}
                </p>
              </Show>
            }
          >
            <div class="flex flex-col gap-1">
              <span class="text-[10px] font-medium text-muted-foreground">
                {isTool() ? "输出" : "思考内容"}
              </span>
              <Show
                when={isTool()}
                fallback={
                  <p
                    class={cn(
                      "whitespace-pre-wrap break-words text-[11px] leading-5",
                      props.step.status === "error"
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
                    "overflow-x-auto whitespace-pre-wrap break-words rounded-[4px] bg-muted/60 px-2 py-1.5 font-mono text-[10px] leading-4",
                    props.step.status === "error"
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
    </div>
  );
};
