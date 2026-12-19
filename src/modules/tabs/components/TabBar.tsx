import { For, Show } from "solid-js";
import { useNavigate } from "@solidjs/router";
import { cn } from "@/shared/lib/utils";
import { CloseIcon } from "@/shared/ui/icons/AppIcons";
import { PlusIcon } from "@/shared/ui/icons/ActionIcons";
import { MAX_TABS, tabStore, type WorkTab } from "../state/tabStore";
import { tabMetaOf } from "../utils/tabMeta";
import { TabIcon } from "./TabIcon";

export const TabBar = () => {
  const navigate = useNavigate();

  const openTab = (tab: WorkTab) => {
    tabStore.activateTab(tab.id);
    navigate(tab.path);
  };

  const addTab = () => {
    const tab = tabStore.addTab();

    if (tab) {
      navigate(tab.path);
    }
  };

  const closeTab = (event: MouseEvent, tab: WorkTab) => {
    event.stopPropagation();
    const wasActive = tabStore.activeTabId() === tab.id;
    const next = tabStore.removeTab(tab.id);

    if (wasActive && next) {
      navigate(next.path);
    }
  };

  return (
    <div class="flex min-w-0 flex-1 items-center gap-1.5 px-1">
      <div class="flex min-w-0 flex-1 items-center gap-1.5" role="tablist" aria-label="工作标签页">
        <For each={tabStore.tabs()}>
          {(tab) => {
            const active = () => tabStore.activeTabId() === tab.id;
            const meta = () => tabMetaOf(tab.path);

            return (
              <div
                role="tab"
                aria-selected={active()}
                title={meta().title}
                class={cn(
                  "group relative flex h-6 min-w-0 max-w-[188px] flex-1 basis-0 cursor-default select-none items-center gap-1.5 rounded-[4px] border px-2 text-[11.5px] outline-none transition-colors",
                  active()
                    ? "border-border bg-card text-foreground shadow-sm"
                    : "border-transparent bg-transparent text-muted-foreground hover:bg-accent/70 hover:text-foreground",
                )}
                onClick={() => openTab(tab)}
                onAuxClick={(event) => {
                  if (event.button === 1) {
                    closeTab(event, tab);
                  }
                }}
              >
                <TabIcon kind={meta().icon} class="h-3.5 w-3.5 shrink-0" />
                <span class="min-w-0 flex-1 truncate">{meta().title}</span>
                <Show when={tabStore.tabs().length > 1}>
                  <button
                    type="button"
                    aria-label={`关闭标签页 ${meta().title}`}
                    class="absolute right-1 top-1/2 inline-flex h-4 w-4 -translate-y-1/2 items-center justify-center rounded-[3px] bg-card text-muted-foreground opacity-0 outline-none transition hover:bg-accent hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring/40 group-hover:opacity-100 group-focus-within:opacity-100"
                    onClick={(event) => closeTab(event, tab)}
                  >
                    <CloseIcon class="h-2.5 w-2.5" />
                  </button>
                </Show>
              </div>
            );
          }}
        </For>
        <Show when={tabStore.tabs().length < MAX_TABS}>
          <button
            type="button"
            aria-label="新建标签页"
            title="新建标签页"
            class="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40"
            onClick={addTab}
          >
            <PlusIcon class="h-3.5 w-3.5" />
          </button>
        </Show>
      </div>
      <div class="h-full min-w-4 flex-1" data-tauri-drag-region />
    </div>
  );
};
