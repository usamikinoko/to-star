import { createEffect, createMemo, createSignal, For, on, onCleanup, onMount, Show } from "solid-js";
import { Dynamic } from "solid-js/web";
import { useNavigate } from "@solidjs/router";
import * as agentApi from "@/modules/agent/services/agentApi";
import { agentStore } from "@/modules/agent/state/agentStore";
import type { AgentSessionSummary } from "@/modules/agent/types/agent.types";
import { formatRelativeTime } from "@/modules/agent/utils/format";
import { logWarn } from "@/modules/logging/services/logger";
import { SETTINGS_NAVIGATION_ITEMS } from "@/modules/settings/config/settingsNavigation";
import { requestSettingsSection } from "@/modules/settings/state/settingsRequest";
import { tabStore } from "@/modules/tabs/state/tabStore";
import { APP_ROUTES } from "@/shared/config/routes";
import { getErrorMessage } from "@/shared/lib/backend";
import { cn } from "@/shared/lib/utils";
import { SearchIcon } from "@/shared/ui/icons/AppIcons";
import { FolderIcon, MessageSquareIcon } from "@/shared/ui/icons/AgentIcons";
import { SettingsIcon } from "@/shared/ui/icons/SettingsIcons";
import { Modal } from "@/shared/ui/modal";
import { closeGlobalSearch } from "../state/globalSearchStore";

type SearchItem = {
  id: string;
  group: "会话" | "页面" | "设置";
  label: string;
  description?: string;
  keywords?: string;
  icon: typeof MessageSquareIcon;
  run: () => void;
};

const PAGES = [
  { id: "page-welcome", label: "欢迎", path: APP_ROUTES.welcome, keywords: "welcome 首页" },
  { id: "page-workspace", label: "工作区", path: APP_ROUTES.workspace, keywords: "workspace 会话" },
  { id: "page-dashboard", label: "信息看板", path: APP_ROUTES.dashboard, keywords: "dashboard 统计 成本" },
  { id: "page-about", label: "关于", path: APP_ROUTES.about, keywords: "about 版本" },
  { id: "page-settings", label: "设置", path: APP_ROUTES.setting, keywords: "settings" },
];

export const GlobalSearchDialog = () => {
  const navigate = useNavigate();
  const [query, setQuery] = createSignal("");
  const [sessions, setSessions] = createSignal<AgentSessionSummary[]>([]);
  const [loading, setLoading] = createSignal(false);
  const [activeIndex, setActiveIndex] = createSignal(0);
  let input: HTMLInputElement | undefined;
  let seq = 0;

  onMount(() => {
    queueMicrotask(() => input?.focus());
  });

  createEffect(
    on(query, (value) => {
      const current = ++seq;
      const keyword = value.trim();

      if (!keyword) {
        setSessions(agentStore.sessions().filter((item) => !item.archived).slice(0, 6));
        setLoading(false);
        return;
      }

      setSessions([]);
      setLoading(true);
      const timer = window.setTimeout(() => {
        void agentApi
          .searchSessions(keyword)
          .then((found) => {
            if (current === seq) {
              setSessions(found.slice(0, 8));
            }
          })
          .catch((error) => {
            if (current === seq) {
              setSessions([]);
              logWarn("search", `全局搜索失败：${getErrorMessage(error)}`);
            }
          })
          .finally(() => {
            if (current === seq) {
              setLoading(false);
            }
          });
      }, 150);

      onCleanup(() => window.clearTimeout(timer));
    }),
  );

  const items = createMemo<SearchItem[]>(() => {
    const keyword = query().trim().toLowerCase();
    const matches = (text: string) => !keyword || text.toLowerCase().includes(keyword);
    const list: SearchItem[] = [];

    for (const session of sessions()) {
      list.push({
        id: `session-${session.id}`,
        group: "会话",
        label: session.title || "新会话",
        description: `${session.archived ? "已归档 · " : ""}${formatRelativeTime(session.updatedAt)}`,
        icon: MessageSquareIcon,
        run: () => navigate(`${APP_ROUTES.workspace}/${session.id}`),
      });
    }

    if (!loading()) {
      for (const page of PAGES) {
        if (!matches(`${page.label} ${page.keywords}`)) {
          continue;
        }

        list.push({
          id: page.id,
          group: "页面",
          label: page.label,
          icon: FolderIcon,
          run: () => navigate(page.path),
        });
      }

      for (const item of SETTINGS_NAVIGATION_ITEMS) {
        if (!matches(`${item.label} ${item.id}`)) {
          continue;
        }

        list.push({
          id: `setting-${item.id}`,
          group: "设置",
          label: item.label,
          icon: SettingsIcon,
          run: () => {
            tabStore.setSettingsSection(item.id);
            requestSettingsSection(item.id);
            navigate(APP_ROUTES.setting);
          },
        });
      }
    }

    return list;
  });

  createEffect(() => {
    const index = activeIndex();
    queueMicrotask(() => {
      document
        .querySelector(`[data-search-index="${index}"]`)
        ?.scrollIntoView({ block: "nearest" });
    });
  });

  const select = (item: SearchItem | undefined) => {
    if (!item) {
      return;
    }

    closeGlobalSearch();
    item.run();
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    const list = items();

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => Math.min(index + 1, Math.max(list.length - 1, 0)));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      select(list[activeIndex()]);
    }
  };

  return (
    <Modal
      open={true}
      onOpenChange={(open) => {
        if (!open) {
          closeGlobalSearch();
        }
      }}
      title="全局搜索"
      class="max-w-[560px]"
    >
      <div class="flex flex-col gap-3">
        <div class="relative">
          <SearchIcon class="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            ref={input}
            value={query()}
            spellcheck={false}
            autocomplete="off"
            placeholder="搜索会话、页面与设置"
            aria-label="全局搜索"
            onInput={(event) => {
              setQuery(event.currentTarget.value);
              setActiveIndex(0);
            }}
            onKeyDown={handleKeyDown}
            class="h-9 w-full rounded-[4px] border border-border bg-card pl-9 pr-3 text-[13px] leading-5 text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-ring focus:ring-2 focus:ring-ring/15"
          />
        </div>

        <div class="max-h-[360px] min-h-[144px] overflow-y-auto rounded-[4px] border border-border bg-card">
          <Show
            when={!loading() && items().length > 0}
            fallback={
              <div class="flex h-28 items-center justify-center text-[13px] text-muted-foreground">
                {loading() ? "搜索中..." : "无匹配结果"}
              </div>
            }
          >
            <For each={items()}>
              {(item, index) => (
                <>
                  <Show when={index() === 0 || items()[index() - 1].group !== item.group}>
                    <div class="px-3 pb-1 pt-2 text-[12px] font-medium leading-4 text-muted-foreground">
                      {item.group}
                    </div>
                  </Show>
                  <button
                    type="button"
                    data-search-index={index()}
                    class={cn(
                      "flex h-9 w-full items-center gap-2 px-3 text-left text-[13px] leading-5 outline-none transition-colors",
                      index() === activeIndex()
                        ? "bg-accent text-accent-foreground"
                        : "text-foreground/80 hover:bg-accent/60",
                    )}
                    onMouseEnter={() => setActiveIndex(index())}
                    onClick={() => select(item)}
                  >
                    <Dynamic component={item.icon} class="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <span class="min-w-0 flex-1 truncate">{item.label}</span>
                    <Show when={item.description}>
                      <span class="shrink-0 text-[12px] tabular-nums text-muted-foreground">
                        {item.description}
                      </span>
                    </Show>
                  </button>
                </>
              )}
            </For>
          </Show>
        </div>
      </div>
    </Modal>
  );
};
