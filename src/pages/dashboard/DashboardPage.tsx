import { createMemo, createSignal, For, onMount, Show } from "solid-js";
import { useNavigate } from "@solidjs/router";
import * as agentApi from "@/modules/agent/services/agentApi";
import { agentStore } from "@/modules/agent/state/agentStore";
import type { AgentSession, AgentSessionSummary } from "@/modules/agent/types/agent.types";
import { formatClock, formatCompact, formatRelativeTime, usageTotal } from "@/modules/agent/utils/format";
import { logWarn } from "@/modules/logging/services/logger";
import { calculateCost, formatCost } from "@/modules/observability/utils/cost";
import { observabilityConfig } from "@/modules/preferences/state/preferencesStore";
import { APP_ROUTES } from "@/shared/config/routes";
import { getErrorMessage } from "@/shared/lib/backend";
import { RefreshCwIcon } from "@/shared/ui/icons/ActionIcons";
import { ChevronRightIcon } from "@/shared/ui/icons/AppIcons";
import { ActivityIcon, CoinsIcon, MessageSquareIcon, SparklesIcon } from "@/shared/ui/icons/AgentIcons";

type SessionDetail = {
  summary: AgentSessionSummary;
  loaded: AgentSession | null;
};

const formatCostValue = (value: number) =>
  formatCost(value, observabilityConfig().currency);

export const DashboardPage = () => {
  const navigate = useNavigate();
  const [summaries, setSummaries] = createSignal<AgentSessionSummary[]>([]);
  const [details, setDetails] = createSignal<SessionDetail[]>([]);
  const [loading, setLoading] = createSignal(true);

  const load = async () => {
    setLoading(true);

    try {
      const list = await agentStore.refreshSessions();
      setSummaries(list);
      const selected = list.slice(0, 100);
      const loaded = await Promise.all(
        selected.map(async (summary) => ({
          summary,
          loaded: await agentApi.getSession(summary.id).catch(() => null),
        })),
      );
      setDetails(loaded);
    } catch (error) {
      logWarn("dashboard", `加载看板数据失败：${getErrorMessage(error)}`);
    } finally {
      setLoading(false);
    }
  };

  onMount(() => {
    void load();
  });

  const sessionRows = createMemo(() => {
    const pricing = observabilityConfig();

    return details()
      .map((detail) => {
        let turns = 0;
        let tokens = 0;
        let cost = 0;

        for (const message of detail.loaded?.messages ?? []) {
          if (message.role !== "assistant") {
            continue;
          }

          turns += 1;
          tokens += usageTotal(message.usage);
          cost += calculateCost(message.usage, pricing);
        }

        return { summary: detail.summary, turns, tokens, cost };
      })
      .sort((left, right) => right.summary.updatedAt - left.summary.updatedAt);
  });

  const totals = createMemo(() => {
    const pricing = observabilityConfig();
    let turns = 0;
    let tokens = 0;
    let cost = 0;
    let modelCalls = 0;
    let cacheRead = 0;
    let cacheWrite = 0;
    let input = 0;

    for (const detail of details()) {
      for (const message of detail.loaded?.messages ?? []) {
        if (message.role !== "assistant") {
          continue;
        }

        turns += 1;
        tokens += usageTotal(message.usage);
        cost += calculateCost(message.usage, pricing);
        modelCalls += message.trace?.filter((item) => item.kind === "model").length ?? 0;
        input += message.usage?.input ?? 0;
        cacheRead += message.usage?.cacheRead ?? 0;
        cacheWrite += message.usage?.cacheWrite ?? 0;
      }
    }

    const cachedBase = input + cacheRead + cacheWrite;

    return {
      turns,
      tokens,
      cost,
      modelCalls,
      cacheRate: cachedBase > 0 ? Math.round((cacheRead / cachedBase) * 100) : 0,
    };
  });

  const recentCalls = createMemo(() => {
    const entries: Array<{
      id: string;
      name: string;
      status: string;
      durationMs: number;
      startedAt: number;
      sessionTitle: string;
    }> = [];

    for (const detail of details()) {
      for (const message of detail.loaded?.messages ?? []) {
        for (const trace of message.trace ?? []) {
          if (trace.kind !== "model") {
            continue;
          }

          entries.push({
            id: `${detail.summary.id}-${trace.id}`,
            name: trace.name,
            status: trace.status,
            durationMs: trace.durationMs,
            startedAt: trace.startedAt,
            sessionTitle: detail.summary.title || "新会话",
          });
        }
      }
    }

    return entries.sort((left, right) => right.startedAt - left.startedAt).slice(0, 6);
  });

  const archivedCount = () => summaries().filter((item) => item.archived).length;

  return (
    <div class="h-full w-full overflow-y-auto px-6 py-8">
      <div class="mx-auto flex w-full max-w-[980px] flex-col gap-6">
        <header class="flex items-start justify-between gap-4">
          <div class="flex flex-col gap-1">
            <h1 class="text-[18px] font-bold leading-7 text-foreground">信息看板</h1>
            <p class="text-sm leading-5 text-muted-foreground">
              本地会话用量、模型调用追踪与成本估算
            </p>
          </div>
          <button
            type="button"
            aria-label="刷新看板"
            class="inline-flex h-8 shrink-0 items-center gap-2 rounded-[4px] border border-border bg-card px-3 text-[13px] text-muted-foreground shadow-soft outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40"
            onClick={() => void load()}
          >
            <RefreshCwIcon class="h-3.5 w-3.5" />
            <span>刷新</span>
          </button>
        </header>

        <Show
          when={!loading()}
          fallback={
            <div class="flex h-24 items-center justify-center rounded-[4px] border border-border bg-card text-[13px] text-muted-foreground shadow-soft">
              加载中...
            </div>
          }
        >
          <div class="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div class="flex flex-col gap-1 rounded-[4px] border border-border bg-card p-4 shadow-soft">
              <span class="inline-flex items-center gap-2 text-[12px] leading-4 text-muted-foreground">
                <MessageSquareIcon class="h-3.5 w-3.5" />
                会话总数
              </span>
              <span class="text-[20px] font-semibold leading-7 tabular-nums text-foreground">
                {summaries().length}
              </span>
              <span class="text-[12px] leading-4 text-muted-foreground">
                已归档 {archivedCount()}
              </span>
            </div>
            <div class="flex flex-col gap-1 rounded-[4px] border border-border bg-card p-4 shadow-soft">
              <span class="inline-flex items-center gap-2 text-[12px] leading-4 text-muted-foreground">
                <ActivityIcon class="h-3.5 w-3.5" />
                对话轮次
              </span>
              <span class="text-[20px] font-semibold leading-7 tabular-nums text-foreground">
                {totals().turns}
              </span>
              <span class="text-[12px] leading-4 text-muted-foreground">
                模型调用 {totals().modelCalls} 次
              </span>
            </div>
            <div class="flex flex-col gap-1 rounded-[4px] border border-border bg-card p-4 shadow-soft">
              <span class="inline-flex items-center gap-2 text-[12px] leading-4 text-muted-foreground">
                <SparklesIcon class="h-3.5 w-3.5" />
                Token 用量
              </span>
              <span class="text-[20px] font-semibold leading-7 tabular-nums text-foreground">
                {formatCompact(totals().tokens)}
              </span>
              <span class="text-[12px] leading-4 text-muted-foreground">
                缓存命中率 {totals().cacheRate}%
              </span>
            </div>
            <div class="flex flex-col gap-1 rounded-[4px] border border-border bg-card p-4 shadow-soft">
              <span class="inline-flex items-center gap-2 text-[12px] leading-4 text-muted-foreground">
                <CoinsIcon class="h-3.5 w-3.5" />
                估算成本
              </span>
              <span class="text-[20px] font-semibold leading-7 tabular-nums text-foreground">
                {formatCostValue(totals().cost)}
              </span>
              <span class="text-[12px] leading-4 text-muted-foreground">按设置单价估算</span>
            </div>
          </div>

          <section class="flex flex-col">
            <h2 class="mb-2 text-sm font-semibold leading-5 text-foreground">会话用量</h2>
            <div class="overflow-hidden rounded-[4px] border border-border bg-card shadow-soft">
              <Show
                when={sessionRows().length > 0}
                fallback={
                  <div class="flex h-16 items-center justify-center text-[13px] text-muted-foreground">
                    暂无会话数据
                  </div>
                }
              >
                <For each={sessionRows().slice(0, 8)}>
                  {(row, index) => (
                    <button
                      type="button"
                      class={`flex w-full items-center gap-4 px-4 py-3 text-left outline-none transition-colors hover:bg-accent/50 focus-visible:bg-accent/60 ${
                        index() > 0 ? "border-t border-border" : ""
                      }`}
                      onClick={() => navigate(`${APP_ROUTES.workspace}/${row.summary.id}`)}
                    >
                      <span class="flex min-w-0 flex-1 flex-col gap-1">
                        <span class="flex min-w-0 items-center gap-2">
                          <span class="truncate text-[13px] font-medium leading-5 text-foreground">
                            {row.summary.title || "新会话"}
                          </span>
                          <Show when={row.summary.archived}>
                            <span class="shrink-0 rounded-[3px] bg-muted px-2 py-0.5 text-[11px] leading-4 text-muted-foreground">
                              已归档
                            </span>
                          </Show>
                        </span>
                        <span class="truncate text-[12px] leading-4 tabular-nums text-muted-foreground">
                          {formatRelativeTime(row.summary.updatedAt)} · {row.turns} 轮 ·{" "}
                          {formatCompact(row.tokens)} tokens
                        </span>
                      </span>
                      <span class="shrink-0 text-[12px] tabular-nums text-muted-foreground">
                        {formatCostValue(row.cost)}
                      </span>
                      <ChevronRightIcon class="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    </button>
                  )}
                </For>
              </Show>
            </div>
          </section>

          <section class="flex flex-col">
            <h2 class="mb-2 text-sm font-semibold leading-5 text-foreground">最近模型调用</h2>
            <div class="overflow-hidden rounded-[4px] border border-border bg-card shadow-soft">
              <Show
                when={recentCalls().length > 0}
                fallback={
                  <div class="flex h-16 items-center justify-center text-[13px] text-muted-foreground">
                    暂无调用记录
                  </div>
                }
              >
                <For each={recentCalls()}>
                  {(call, index) => (
                    <div
                      class={`flex items-center gap-4 px-4 py-3 ${
                        index() > 0 ? "border-t border-border" : ""
                      }`}
                    >
                      <span
                        class={`h-1.5 w-1.5 shrink-0 rounded-full ${
                          call.status === "error"
                            ? "bg-destructive"
                            : call.status === "aborted"
                              ? "bg-muted-foreground/50"
                              : "bg-emerald-500/80"
                        }`}
                      />
                      <div class="flex min-w-0 flex-1 flex-col gap-1">
                        <span class="truncate text-[13px] leading-5 text-foreground">
                          {call.name}
                        </span>
                        <span class="truncate text-[12px] leading-4 text-muted-foreground">
                          {call.sessionTitle}
                        </span>
                      </div>
                      <span class="shrink-0 whitespace-nowrap text-[12px] tabular-nums text-muted-foreground">
                        {Math.max(0, Math.round(call.durationMs))}ms
                      </span>
                      <span class="shrink-0 whitespace-nowrap text-right text-[12px] tabular-nums text-muted-foreground">
                        {formatClock(call.startedAt)}
                      </span>
                    </div>
                  )}
                </For>
              </Show>
            </div>
          </section>
        </Show>
      </div>
    </div>
  );
};
