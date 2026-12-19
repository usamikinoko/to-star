import { createEffect, createSignal, For, Match, on, Show, Switch } from "solid-js";
import { Dynamic } from "solid-js/web";
import { cn } from "@/shared/lib/utils";
import { logError } from "@/modules/logging/services/logger";
import { getErrorMessage } from "@/shared/lib/backend";
import { Button } from "@/shared/ui/button";
import { askConfirm } from "@/shared/ui/confirm";
import { PlusIcon } from "@/shared/ui/icons/ActionIcons";
import type { FloatingAnchor } from "@/shared/ui/floating-card";
import { tabStore } from "@/modules/tabs/state/tabStore";
import { EXTENSION_KIND_ORDER, EXTENSION_META } from "../config/extensionKinds";
import { extensionStore } from "../state/extensionStore";
import type { ExtensionItem, ExtensionKind } from "../types/extension.types";
import { ExtensionDetailCard } from "./ExtensionDetailCard";
import { ExtensionEditorDialog } from "./ExtensionEditorDialog";
import { ExtensionRow } from "./ExtensionRow";

const validKind = (value: string): ExtensionKind =>
  EXTENSION_KIND_ORDER.includes(value as ExtensionKind)
    ? (value as ExtensionKind)
    : "skill";

export const ExtensionsSettings = () => {
  const [kind, setKind] = createSignal<ExtensionKind>(
    validKind(tabStore.extensionKindOf()),
  );
  const [loading, setLoading] = createSignal(true);
  const [editing, setEditing] = createSignal<ExtensionItem | null | undefined>(undefined);
  const [detail, setDetail] = createSignal<{
    item: ExtensionItem;
    anchor: FloatingAnchor;
  } | null>(null);

  createEffect(
    on(
      () => tabStore.activeTabId(),
      () => {
        setDetail(null);
        setEditing(undefined);
        setKind(validKind(tabStore.extensionKindOf()));
      },
    ),
  );

  createEffect(() => {
    const current = kind();
    setLoading(!extensionStore.loadedKinds()[current]);
    void extensionStore
      .ensureLoaded(current)
      .catch(() => undefined)
      .finally(() => {
        if (kind() === current) {
          setLoading(false);
        }
      });
  });

  const selectKind = (next: ExtensionKind) => {
    if (next === kind()) {
      return;
    }

    setDetail(null);
    setEditing(undefined);
    setKind(next);
    tabStore.setExtensionKind(next);
  };

  const currentItems = () => extensionStore.listOf(kind());
  const meta = () => EXTENSION_META[kind()];
  const manageable = () => kind() === "prompt";

  const handleDelete = async (item: ExtensionItem) => {
    setDetail(null);
    const confirmed = await askConfirm({
      title: `删除${meta().dialogTitle}`,
      message: `确定删除「${item.name}」吗？此操作不可撤销。`,
      confirmText: "删除",
      danger: true,
    });

    if (!confirmed) {
      return;
    }

    try {
      await extensionStore.remove(kind(), item);
    } catch (error) {
      logError("extensions", `删除${meta().dialogTitle}失败：${getErrorMessage(error)}`);
    }
  };

  const handleAdd = () => {
    setDetail(null);
    setEditing(null);
  };

  const handleSaved = () => {
    setEditing(undefined);
    setDetail(null);
  };

  return (
    <div class="flex w-full flex-col gap-5">
      <header class="flex flex-col">
        <h2 class="text-[18px] font-bold leading-7 text-foreground">拓展</h2>
        <p class="mt-0.5 text-sm text-muted-foreground">
          管理本地技能、工具、提示词与 MCP 拓展
        </p>
      </header>

      <div class="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="拓展切换">
        <For each={EXTENSION_KIND_ORDER}>
          {(item) => {
            const info = EXTENSION_META[item];
            return (
              <button
                type="button"
                role="tab"
                aria-selected={kind() === item}
                class={cn(
                  "flex h-8 items-center gap-1.5 rounded-[4px] border px-2.5 text-[13px] leading-5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/40",
                  kind() === item
                    ? "border-border bg-accent text-foreground"
                    : "border-border bg-card text-muted-foreground hover:bg-accent/70 hover:text-foreground",
                )}
                onClick={() => selectKind(item)}
              >
                <Dynamic component={info.icon} class="h-3.5 w-3.5 shrink-0" />
                <span class="truncate">{info.plural}</span>
              </button>
            );
          }}
        </For>
      </div>

      <section class="flex flex-col">
        <h3 class="mb-2 text-sm font-semibold leading-5 text-foreground">拓展设置</h3>
        <Show when={manageable()}>
          <Button
            variant="outline"
            onClick={handleAdd}
            class="mb-3 h-9 w-full gap-1.5 px-3.5 text-sm"
          >
            <PlusIcon class="h-4 w-4" />
            {meta().addLabel}
          </Button>
        </Show>
        <div class="overflow-hidden rounded-[4px] border border-border bg-card shadow-soft">
          <Switch>
            <Match when={loading()}>
              <div class="flex h-16 items-center justify-center text-sm text-muted-foreground">
                加载中...
              </div>
            </Match>
            <Match when={currentItems().length === 0}>
              <div class="flex h-16 items-center justify-center text-sm text-muted-foreground">
                暂无{meta().plural}
              </div>
            </Match>
            <Match when={currentItems().length > 0}>
              <For each={currentItems()}>
                {(item, index) => (
                  <ExtensionRow
                    item={item}
                    divided={index() > 0}
                    onOpenDetail={(el) => {
                      const current = detail();

                      if (current?.anchor.el === el) {
                        setDetail(null);
                        return;
                      }

                      setDetail({
                        item,
                        anchor: { el, rect: el.getBoundingClientRect() },
                      });
                    }}
                    onEdit={
                      manageable()
                        ? () => {
                            setDetail(null);
                            setEditing(item);
                          }
                        : undefined
                    }
                    onDelete={manageable() ? () => void handleDelete(item) : undefined}
                  />
                )}
              </For>
            </Match>
          </Switch>
        </div>
      </section>

      <Show when={detail()}>
        {(current) => (
          <ExtensionDetailCard
            item={current().item}
            anchor={current().anchor}
            onClose={() => setDetail(null)}
          />
        )}
      </Show>

      <Show when={editing() !== undefined}>
        <ExtensionEditorDialog
          kind={kind()}
          item={editing() ?? null}
          existingIds={currentItems().map((item) => item.id)}
          onClose={() => setEditing(undefined)}
          onSaved={handleSaved}
        />
      </Show>
    </div>
  );
};
