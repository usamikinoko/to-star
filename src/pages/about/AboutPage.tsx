import { For } from "solid-js";
import { Dynamic } from "solid-js/web";
import { openRepository } from "@/modules/application-menu/services/appCommands";
import { isTauriRuntime } from "@/shared/lib/backend";
import { Button } from "@/shared/ui/button";
import {
  ActivityIcon,
  MessageSquareIcon,
  SparklesIcon,
  WrenchIcon,
} from "@/shared/ui/icons/AgentIcons";

const REPOSITORY_URL = "https://github.com/usamikinoko/to-star";

const FEATURES = [
  {
    icon: SparklesIcon,
    title: "本地优先工作台",
    description: "配置、会话、扩展与日志保存在本地，支持备份与归档恢复",
  },
  {
    icon: MessageSquareIcon,
    title: "Agent 会话体验",
    description: "流式回答、思考链展开、上下文预算与并行子 Agent 编排",
  },
  {
    icon: WrenchIcon,
    title: "可扩展能力",
    description: "支持 Skill、工具、提示词与 MCP 扩展，以及工作区权限控制",
  },
];

const INFO = [
  { label: "版本", value: "0.1.0" },
  { label: "技术栈", value: "Tauri 2 · SolidJS · Tailwind CSS" },
  { label: "包名", value: "com.tostar.workbench" },
];

export const AboutPage = () => {
  const openSource = () => {
    if (isTauriRuntime()) {
      void openRepository();
      return;
    }

    window.open(REPOSITORY_URL, "_blank", "noopener,noreferrer");
  };

  return (
    <div class="h-full w-full overflow-y-auto px-6 py-8">
      <div class="mx-auto flex w-full max-w-[760px] flex-col gap-6">
        <header class="flex flex-col gap-1">
          <h1 class="text-[18px] font-bold leading-7 text-foreground">关于</h1>
          <p class="text-sm leading-5 text-muted-foreground">轻量级 Agent 工作台</p>
        </header>

        <section class="flex items-center gap-4 rounded-[4px] border border-border bg-card p-4 shadow-soft">
          <span class="flex h-12 w-12 shrink-0 items-center justify-center rounded-[6px] bg-accent text-foreground">
            <SparklesIcon class="h-6 w-6" />
          </span>
          <div class="flex min-w-0 flex-col gap-1">
            <div class="flex items-center gap-2">
              <span class="text-[18px] font-bold leading-7 text-foreground">To Star</span>
              <span class="rounded-[3px] bg-muted px-2 py-0.5 text-[11px] leading-4 tabular-nums text-muted-foreground">
                v0.1.0
              </span>
            </div>
            <p class="text-[13px] leading-5 text-muted-foreground">
              面向本地桌面环境的轻量级 Agent 工作台，集成模型配置、工具调用与会话管理。
            </p>
          </div>
        </section>

        <section class="flex flex-col">
          <h2 class="mb-2 text-sm font-semibold leading-5 text-foreground">核心能力</h2>
          <div class="overflow-hidden rounded-[4px] border border-border bg-card shadow-soft">
            <For each={FEATURES}>
              {(feature, index) => (
                <div
                  class={`flex items-start gap-3 px-4 py-3 ${
                    index() > 0 ? "border-t border-border" : ""
                  }`}
                >
                  <span class="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-[4px] bg-muted text-muted-foreground">
                    <Dynamic component={feature.icon} class="h-3.5 w-3.5" />
                  </span>
                  <div class="flex min-w-0 flex-col gap-1">
                    <span class="text-[13px] font-medium leading-5 text-foreground">
                      {feature.title}
                    </span>
                    <span class="text-[13px] leading-5 text-muted-foreground">
                      {feature.description}
                    </span>
                  </div>
                </div>
              )}
            </For>
          </div>
        </section>

        <section class="flex flex-col">
          <h2 class="mb-2 text-sm font-semibold leading-5 text-foreground">应用信息</h2>
          <div class="overflow-hidden rounded-[4px] border border-border bg-card shadow-soft">
            <For each={INFO}>
              {(item, index) => (
                <div
                  class={`flex items-center justify-between gap-4 px-4 py-3 ${
                    index() > 0 ? "border-t border-border" : ""
                  }`}
                >
                  <span class="text-[13px] leading-5 text-muted-foreground">{item.label}</span>
                  <span
                    class={`text-right text-[13px] leading-5 text-foreground ${
                      item.label === "包名" ? "font-mono text-[12px]" : ""
                    }`}
                  >
                    {item.value}
                  </span>
                </div>
              )}
            </For>
          </div>
        </section>

        <section class="flex items-center justify-between gap-4 rounded-[4px] border border-border bg-card px-4 py-3 shadow-soft">
          <div class="flex min-w-0 items-center gap-3">
            <ActivityIcon class="h-4 w-4 shrink-0 text-muted-foreground" />
            <div class="flex min-w-0 flex-col gap-1">
              <span class="text-[13px] font-medium leading-5 text-foreground">源码仓库</span>
              <span class="truncate font-mono text-[12px] leading-4 text-muted-foreground">
                {REPOSITORY_URL}
              </span>
            </div>
          </div>
          <Button variant="outline" class="h-8 shrink-0 px-4 text-[13px]" onClick={openSource}>
            打开仓库
          </Button>
        </section>
      </div>
    </div>
  );
};
