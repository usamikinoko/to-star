import { createEffect, createSignal, For, Match, Show, Switch } from "solid-js";
import { Dynamic } from "solid-js/web";
import { cn } from "@/shared/lib/utils";
import { logError } from "@/modules/logging/services/logger";
import { getErrorMessage } from "@/shared/lib/backend";
import { Button } from "@/shared/ui/button";
import { askConfirm } from "@/shared/ui/confirm";
import { PlusIcon } from "@/shared/ui/icons/ActionIcons";
import type { FloatingAnchor } from "@/shared/ui/floating-card";
import {
  EXTENSION_KIND_ORDER,
  EXTENSION_META,
} from "../config/extensionKinds";
import { extensionStore } from "../state/extensionStore";
import type { ExtensionItem, ExtensionKind } from "../types/extension.types";
import { ExtensionDetailCard } from "./ExtensionDetailCard";
import { ExtensionEditorDialog } from "./ExtensionEditorDialog";
import { ExtensionRow } from "./ExtensionRow";

export const ExtensionsSettings = () => {
  const [kind, setKind] = createSignal<ExtensionKind>("skill");
  const [loading, setLoading] = createSignal(true);
  const [editing, setEditing] = createSignal<ExtensionItem | null | undefined>(undefined);
  const [detail, setDetail] = createSignal<{
    item: ExtensionItem;
    anchor: FloatingAnchor;
  } | null>(null);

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
    setDetail(null);
    setEditing(undefined);
    setKind(next);
  };

  const currentItems = () => extensionStore.listOf(kind());
  const meta = () => EXTENSION_META[kind()];

  const handleDelete = async (item: ExtensionItem) => {
    setDetail(null);
    const confirmed = await askConfirm({
      title: `删除${meta().dialogTitle}`,
      message: `确认删除「${item.name}」？对应的本地文件会一并移除，不可恢复。`,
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

      <section class="flex flex-col gap-2">
        <h3 class="text-sm font-semibold leading-5 text-foreground">拓展切换</h3>
        <div class="grid grid-cols-4 gap-2">
          <For each={EXTENSION_KIND_ORDER}>
            {(item) => {
              const info = EXTENSION_META[item];
              return (
                <button
                  type="button"
                  class={cn(
                    "flex h-10 items-center justify-center gap-2 rounded-[4px] border px-3 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/40",
                    kind() === item
                      ? "border-border bg-accent text-foreground"
                      : "border-border bg-card text-muted-foreground hover:bg-accent/70 hover:text-foreground",
                  )}
                  onClick={() => selectKind(item)}
                >
                  <Dynamic component={info.icon} class="h-4 w-4 shrink-0" />
                  <span class="truncate">{info.plural}</span>
                </button>
              );
            }}
          </For>
        </div>
      </section>

      <section class="flex flex-col gap-2">
        <h3 class="text-sm font-semibold leading-5 text-foreground">拓展设置</h3>
        <div class="flex items-start gap-4">
          <nav class="flex w-32 shrink-0 flex-col gap-1" aria-label="拓展分类">
            <For each={EXTENSION_KIND_ORDER}>
              {(item) => {
                const info = EXTENSION_META[item];
                return (
                  <button
                    type="button"
                    aria-current={kind() === item ? "page" : undefined}
                    class={cn(
                      "flex h-9 w-full items-center gap-2.5 rounded-[4px] px-2.5 text-left text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/30",
                      kind() === item
                        ? "bg-accent text-foreground"
                        : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
                    )}
                    onClick={() => selectKind(item)}
                  >
                    <Dynamic component={info.icon} class="h-4 w-4 shrink-0" />
                    <span class="truncate">{info.navLabel}</span>
                  </button>
                );
              }}
            </For>
          </nav>

          <div class="flex min-w-0 flex-1 flex-col gap-3">
            <Button
              variant="outline"
              onClick={handleAdd}
              class="h-9 w-full gap-1.5 px-3.5 text-sm"
            >
              <PlusIcon class="h-4 w-4" />
              {meta().addLabel}
            </Button>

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
                        kind={kind()}
                        item={item}
                        divided={index() > 0}
                        onOpenDetail={(event) => {
                          const el = event.currentTarget as HTMLElement;
                          setDetail({
                            item,
                            anchor: { el, rect: el.getBoundingClientRect() },
                          });
                        }}
                        onEdit={() => {
                          setDetail(null);
                          setEditing(item);
                        }}
                        onDelete={() => void handleDelete(item)}
                      />
                    )}
                  </For>
                </Match>
              </Switch>
            </div>
          </div>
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
