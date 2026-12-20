import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Modal } from "@/shared/ui/modal";
import { SearchField } from "@/shared/ui/search-field";
import type { RemoteModel } from "../types/provider.types";

type ModelSelectionModalProps = {
  open: boolean;
  models: RemoteModel[];
  existingIds: string[];
  onClose: () => void;
  onConfirm: (models: RemoteModel[]) => void;
};

export const ModelSelectionModal = (props: ModelSelectionModalProps) => {
  const [query, setQuery] = createSignal("");
  const [selected, setSelected] = createSignal<Set<string>>(new Set());

  createEffect(() => {
    if (props.open) {
      setQuery("");
      setSelected(new Set<string>());
    }
  });

  const filteredModels = createMemo(() => {
    const keyword = query().trim().toLowerCase();

    if (!keyword) {
      return props.models;
    }

    return props.models.filter(
      (model) =>
        model.id.toLowerCase().includes(keyword) ||
        model.displayName.toLowerCase().includes(keyword),
    );
  });

  const toggleModel = (id: string, checked: boolean) => {
    setSelected((previous) => {
      const next = new Set(previous);

      if (checked) {
        next.add(id);
      } else {
        next.delete(id);
      }

      return next;
    });
  };

  const handleConfirm = () => {
    props.onConfirm(props.models.filter((model) => selected().has(model.id)));
  };

  return (
    <Modal
      open={props.open}
      onOpenChange={(open) => {
        if (!open) {
          props.onClose();
        }
      }}
      title="选择模型"
      class="max-w-[560px]"
      footerRight={
        <>
          <Button
            variant="outline"
            onClick={props.onClose}
            class="h-8 px-4 text-[13px]"
          >
            取消
          </Button>
          <Button
            disabled={selected().size === 0}
            onClick={handleConfirm}
            class="h-8 px-4 text-[13px]"
          >
            确认
          </Button>
        </>
      }
    >
      <SearchField
        value={query()}
        onInput={setQuery}
        ariaLabel="搜索模型"
        placeholder="搜索模型"
        buttonLabel="搜索模型"
      />
      <div class="mt-4 max-h-[320px] overflow-y-auto rounded-[4px] border border-border">
        <Show
          when={filteredModels().length > 0}
          fallback={
            <div class="flex h-20 items-center justify-center text-[13px] text-muted-foreground">
              未获取到可用模型
            </div>
          }
        >
          <For each={filteredModels()}>
            {(model) => {
              const exists = () => props.existingIds.includes(model.id);

              return (
                <label
                  class={cn(
                    "flex min-h-10 items-center gap-2 border-b border-border px-4 py-2 text-[13px] last:border-b-0",
                    exists()
                      ? "cursor-not-allowed bg-muted/40 text-muted-foreground"
                      : "cursor-pointer text-foreground hover:bg-muted",
                  )}
                >
                  <input
                    type="checkbox"
                    checked={selected().has(model.id)}
                    disabled={exists()}
                    onChange={(event) => toggleModel(model.id, event.currentTarget.checked)}
                    class="h-4 w-4 shrink-0 accent-ring"
                  />
                  <span class="min-w-0 flex-1 truncate">{model.id}</span>
                  <Show when={model.displayName !== model.id}>
                    <span class="max-w-40 truncate text-muted-foreground">
                      {model.displayName}
                    </span>
                  </Show>
                </label>
              );
            }}
          </For>
        </Show>
      </div>
    </Modal>
  );
};
