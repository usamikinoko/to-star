import { createSignal, For, Show } from "solid-js";
import { useNavigate } from "@solidjs/router";
import { cn } from "@/shared/lib/utils";
import { ContextMenu } from "@/shared/ui/context-menu";
import { CloseIcon } from "@/shared/ui/icons/AppIcons";
import { PlusIcon } from "@/shared/ui/icons/ActionIcons";
import { RenameDialog } from "@/shared/ui/rename-dialog";
import { MAX_TABS, tabStore, type WorkTab } from "../state/tabStore";
import { tabMetaOf } from "../utils/tabMeta";
import { TabIcon } from "./TabIcon";

type TabMenuState = {
  x: number;
  y: number;
  tab: WorkTab;
};

export const TabBar = () => {
  const navigate = useNavigate();
  const [menu, setMenu] = createSignal<TabMenuState | null>(null);
  const [renameTarget, setRenameTarget] = createSignal<WorkTab | null>(null);

  const titleOf = (tab: WorkTab) => tab.customTitle?.trim() || tabMetaOf(tab.path).title;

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

  const closeTab = (tab: WorkTab) => {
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
            const title = () => titleOf(tab);

            return (
              <div
                role="tab"
                aria-selected={active()}
                title={title()}
                class={cn(
                  "group flex h-8 min-w-0 max-w-[188px] flex-1 basis-0 cursor-default select-none items-center gap-1.5 rounded-[4px] border px-2.5 text-xs outline-none transition-colors",
                  active()
                    ? "border-border bg-card text-foreground shadow-sm"
                    : "border-transparent bg-transparent text-muted-foreground hover:bg-accent/70 hover:text-foreground",
                )}
                onClick={() => openTab(tab)}
                onAuxClick={(event) => {
                  if (event.button === 1 && tabStore.tabs().length > 1) {
                    closeTab(tab);
                  }
                }}
                onContextMenu={(event) => {
                  event.preventDefault();
                  setMenu({ x: event.clientX, y: event.clientY, tab });
                }}
              >
                <TabIcon kind={meta().icon} class="h-3.5 w-3.5 shrink-0" />
                <span class="min-w-0 flex-1 truncate">{title()}</span>
                <Show when={tabStore.tabs().length > 1}>
                  <button
                    type="button"
                    aria-label={`关闭标签页 ${title()}`}
                    class="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[3px] text-muted-foreground opacity-0 outline-none transition hover:bg-accent hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring/40 group-hover:opacity-100 group-focus-within:opacity-100"
                    onClick={(event) => {
                      event.stopPropagation();
                      closeTab(tab);
                    }}
                  >
                    <CloseIcon class="h-3 w-3" />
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
            class="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40"
            onClick={addTab}
          >
            <PlusIcon class="h-4 w-4" />
          </button>
        </Show>
      </div>
      <div class="h-full min-w-4 flex-1" data-tauri-drag-region />
      <Show when={menu()}>
        {(current) => (
          <ContextMenu
            x={current().x}
            y={current().y}
            onClose={() => setMenu(null)}
            items={[
              {
                label: "重命名",
                onSelect: () => setRenameTarget(current().tab),
              },
              {
                label: "删除",
                danger: true,
                disabled: tabStore.tabs().length <= 1,
                onSelect: () => closeTab(current().tab),
              },
            ]}
          />
        )}
      </Show>
      <Show when={renameTarget()}>
        {(tab) => (
          <RenameDialog
            title="重命名标签页"
            initialValue={titleOf(tab())}
            placeholder="输入标签页名称"
            onClose={() => setRenameTarget(null)}
            onConfirm={(value) => tabStore.renameTab(tab().id, value)}
          />
        )}
      </Show>
    </div>
  );
};
