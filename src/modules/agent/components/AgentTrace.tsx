import { createEffect, createMemo, createSignal, For, on, Show } from "solid-js";
import { cn } from "@/shared/lib/utils";
import { BotIcon } from "@/shared/ui/icons/AgentIcons";
import { ChevronRightIcon } from "@/shared/ui/icons/AppIcons";
import type { AgentStep, AgentStepAgentMeta } from "../types/agent.types";
import { AgentTraceStep, stepStatusText } from "./AgentTraceStep";

type AgentTraceProps = {
  steps: AgentStep[];
  running?: boolean;
};

type TraceGroup =
  | { type: "step"; step: AgentStep }
  | {
      type: "delegation";
      spawn: AgentStep | null;
      agent: AgentStepAgentMeta;
      steps: AgentStep[];
    };

const fallbackAgent = (spawn: AgentStep): AgentStepAgentMeta => {
  const args = spawn.tool?.args ?? {};
  const role = typeof args.name === "string" ? args.name.trim() : "";
  const task = typeof args.task === "string" ? args.task.trim() : "";

  return {
    id: `delegation-${spawn.id}`,
    name: "子 Agent",
    role: role || "任务执行",
    task: task || null,
    model: null,
  };
};

const groupSteps = (steps: AgentStep[]) => {
  const agentSteps = new Map<
    string,
    { agent: AgentStepAgentMeta; steps: AgentStep[] }
  >();

  for (const step of steps) {
    if (!step.agent) {
      continue;
    }

    const key = step.agent.id || step.agent.name;
    const entry = agentSteps.get(key);

    if (entry) {
      entry.steps.push(step);
    } else {
      agentSteps.set(key, { agent: step.agent, steps: [step] });
    }
  }

  const used = new Set<string>();
  const groups: TraceGroup[] = [];

  for (const step of steps) {
    if (step.agent) {
      continue;
    }

    if (step.kind === "tool" && step.tool?.name === "spawn_subagent") {
      const preferred = step.delegationId
        ? (agentSteps.has(step.delegationId) ? step.delegationId : undefined)
        : Array.from(agentSteps.keys()).find((item) => !used.has(item));
      const key = preferred;
      const entry = key ? agentSteps.get(key) : undefined;

      if (key && entry) {
        used.add(key);
        groups.push({
          type: "delegation",
          spawn: step,
          agent: entry.agent,
          steps: entry.steps,
        });
      } else {
        groups.push({
          type: "delegation",
          spawn: step,
          agent: fallbackAgent(step),
          steps: [],
        });
      }

      continue;
    }

    groups.push({ type: "step", step });
  }

  for (const [key, entry] of agentSteps) {
    if (!used.has(key)) {
      groups.push({ type: "delegation", spawn: null, agent: entry.agent, steps: entry.steps });
    }
  }

  return groups;
};

const groupStatus = (group: Extract<TraceGroup, { type: "delegation" }>) => {
  if (group.spawn) {
    return stepStatusText(group.spawn);
  }

  if (group.steps.some((step) => step.status === "running")) {
    return "进行中";
  }

  if (group.steps.some((step) => step.status === "error")) {
    return "失败";
  }

  if (group.steps.some((step) => step.status === "aborted")) {
    return "已中断";
  }

  return "";
};

export const AgentTrace = (props: AgentTraceProps) => {
  const [open, setOpen] = createSignal(Boolean(props.running));
  const [activeId, setActiveId] = createSignal<string | null>(null);
  const [openGroups, setOpenGroups] = createSignal<Record<string, boolean>>({});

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

  const groups = createMemo(() => groupSteps(props.steps));

  const counts = createMemo(() => {
    const agents = new Set<string>();
    let think = 0;
    let tool = 0;
    let error = 0;

    for (const step of props.steps) {
      if (step.agent?.id) {
        agents.add(step.agent.id);
      }

      if (step.kind === "think") {
        think += 1;
      } else if (step.tool?.name !== "spawn_subagent") {
        tool += 1;
      }

      if (step.status === "error") {
        error += 1;
      }
    }

    return { think, tool, error, agents: agents.size };
  });

  const summary = createMemo(() => {
    const parts = [`${props.steps.length} 步`];

    if (counts().think > 0) {
      parts.push(`${counts().think} 次思考`);
    }

    if (counts().tool > 0) {
      parts.push(`${counts().tool} 次工具`);
    }

    if (counts().agents > 0) {
      parts.push(`${counts().agents} 个子 Agent`);
    }

    if (counts().error > 0) {
      parts.push(`${counts().error} 次失败`);
    }

    return parts.join(" · ");
  });

  const toggleStep = (id: string) => setActiveId((current) => (current === id ? null : id));

  const groupKey = (group: Extract<TraceGroup, { type: "delegation" }>) =>
    group.spawn?.id ?? `agent-${group.agent.id}`;

  const isGroupOpen = (group: Extract<TraceGroup, { type: "delegation" }>) => {
    const stored = openGroups()[groupKey(group)];

    if (stored !== undefined) {
      return stored;
    }

    return (
      group.spawn?.status === "running" ||
      (!group.spawn && group.steps.some((step) => step.status === "running"))
    );
  };

  const toggleGroup = (group: Extract<TraceGroup, { type: "delegation" }>) => {
    const key = groupKey(group);
    const next = !isGroupOpen(group);
    setOpenGroups((previous) => ({ ...previous, [key]: next }));
  };

  return (
    <section class="overflow-hidden rounded-[4px] border border-border bg-muted/30">
      <button
        type="button"
        class="flex h-8 w-full items-center gap-1.5 px-2.5 text-left text-[11px] outline-none transition-colors hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40"
        aria-expanded={open()}
        onClick={() => setOpen((value) => !value)}
      >
        <ChevronRightIcon
          class={cn(
            "h-3 w-3 shrink-0 text-muted-foreground transition-transform",
            open() && "rotate-90",
          )}
        />
        <span class="shrink-0 font-medium text-foreground/85">
          {props.running ? "执行中" : "执行过程"}
        </span>
        <span class="min-w-0 flex-1 truncate text-[10px] text-muted-foreground">{summary()}</span>
        <Show when={props.running}>
          <span class="h-1 w-1 shrink-0 animate-pulse rounded-full bg-primary" />
        </Show>
      </button>

      <Show when={open()}>
        <ol class="flex flex-col gap-0.5 border-t border-border p-1">
          <For each={groups()}>
            {(group) => {
              if (group.type === "step") {
                return (
                  <li class="flex flex-col">
                    <AgentTraceStep
                      step={group.step}
                      expanded={activeId() === group.step.id}
                      onToggle={() => toggleStep(group.step.id)}
                    />
                  </li>
                );
              }

              const status = () => groupStatus(group);
              const task = () => group.agent.task?.trim() ?? "";
              const result = () => group.spawn?.detail.trim() ?? "";
              const dependsOn = () => {
                const raw = group.spawn?.tool?.args?.depends_on;
                return Array.isArray(raw)
                  ? raw.filter(
                      (item): item is string =>
                        typeof item === "string" && item.trim().length > 0,
                    )
                  : [];
              };

              return (
                <li class="overflow-hidden rounded-[4px] border border-border bg-card">
                  <button
                    type="button"
                    class="flex min-h-8 w-full items-center gap-1.5 px-1.5 py-1 text-left outline-none transition-colors hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40"
                    aria-expanded={isGroupOpen(group)}
                    onClick={() => toggleGroup(group)}
                  >
                    <ChevronRightIcon
                      class={cn(
                        "h-2.5 w-2.5 shrink-0 text-muted-foreground transition-transform",
                        isGroupOpen(group) && "rotate-90",
                      )}
                    />
                    <span class="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[2px] bg-muted text-muted-foreground">
                      <BotIcon class="h-3 w-3" />
                    </span>
                    <span class="shrink-0 text-[11px] font-medium text-foreground">
                      {group.agent.name}
                    </span>
                    <span class="min-w-0 truncate text-[10px] text-muted-foreground">
                      {group.agent.role}
                    </span>
                    <Show when={group.agent.model}>
                      <span class="hidden shrink-0 text-[10px] text-muted-foreground md:inline">
                        {group.agent.model}
                      </span>
                    </Show>
                    <Show when={status()}>
                      <span
                        class={cn(
                          "ml-auto w-11 shrink-0 text-right text-[10px] tabular-nums text-muted-foreground",
                          group.spawn?.status === "error" && "text-destructive",
                        )}
                      >
                        {status()}
                      </span>
                    </Show>
                  </button>

                  <Show when={isGroupOpen(group)}>
                    <div class="flex max-h-[480px] flex-col gap-1 overflow-y-auto overscroll-contain border-t border-border bg-muted/20 p-1.5">
                      <Show when={task()}>
                        <div class="flex flex-col gap-0.5 rounded-[4px] border border-border bg-card px-2 py-1.5">
                          <span class="text-[10px] font-medium text-muted-foreground">任务</span>
                          <p class="whitespace-pre-wrap break-words text-[11px] leading-5 text-foreground/80">
                            {task()}
                          </p>
                          <Show when={dependsOn().length > 0}>
                            <div class="mt-0.5 flex items-center gap-1.5 text-[10px] text-muted-foreground">
                              <span class="shrink-0 font-medium">依赖</span>
                              <span class="min-w-0 truncate font-mono">
                                {dependsOn().join(" → ")}
                              </span>
                            </div>
                          </Show>
                        </div>
                      </Show>
                      <div class="flex flex-col gap-0.5">
                        <For each={group.steps}>
                          {(step) => (
                            <AgentTraceStep
                              step={step}
                              expanded={activeId() === step.id}
                              onToggle={() => toggleStep(step.id)}
                            />
                          )}
                        </For>
                      </div>
                      <Show when={group.steps.length === 0 && group.spawn?.status === "running"}>
                        <p class="px-2 py-1 text-[11px] leading-5 text-muted-foreground">
                          正在准备子任务…
                        </p>
                      </Show>
                      <Show when={result()}>
                        <div class="flex flex-col gap-0.5 rounded-[4px] border border-border bg-card px-2 py-1.5">
                          <span class="text-[10px] font-medium text-muted-foreground">结果</span>
                          <p
                            class={cn(
                              "whitespace-pre-wrap break-words text-[11px] leading-5",
                              group.spawn?.status === "error"
                                ? "text-destructive"
                                : "text-foreground/80",
                            )}
                          >
                            {result()}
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
    </section>
  );
};
