import { createSignal, For, Match, onMount, Show, Switch } from "solid-js";
import { logError, logInfo } from "@/modules/logging/services/logger";
import { notifyError, notifyInfo } from "@/modules/message/state/messageStore";
import { getErrorMessage } from "@/shared/lib/backend";
import { Button } from "@/shared/ui/button";
import { askConfirm } from "@/shared/ui/confirm";
import { PlusIcon } from "@/shared/ui/icons/ActionIcons";
import { deleteProvider, listProviders } from "../services/providerService";
import type { ProviderConfig } from "../types/provider.types";
import { ProviderConfigModal } from "./ProviderConfigModal";
import { ProviderListItem } from "./ProviderListItem";

export const ProvidersSettings = () => {
  const [providers, setProviders] = createSignal<ProviderConfig[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [loadError, setLoadError] = createSignal<string | null>(null);
  const [editingProvider, setEditingProvider] = createSignal<ProviderConfig | null | undefined>(
    undefined,
  );

  onMount(async () => {
    try {
      setProviders(await listProviders());
    } catch (error) {
      setLoadError(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  });

  const handleSaved = (saved: ProviderConfig) => {
    setProviders((previous) => {
      const index = previous.findIndex((provider) => provider.id === saved.id);

      if (index < 0) {
        return [...previous, saved];
      }

      const next = [...previous];
      next[index] = saved;
      return next;
    });
    setEditingProvider(undefined);
  };

  const handleRequestDelete = async (provider: ProviderConfig) => {
    setEditingProvider(undefined);
    const confirmed = await askConfirm({
      title: "删除提供商",
      message: `确定删除「${provider.name}」吗？此操作不可撤销。`,
      confirmText: "删除",
      danger: true,
    });

    if (!confirmed) {
      return;
    }

    try {
      await deleteProvider(provider.id);
      setProviders((previous) => previous.filter((item) => item.id !== provider.id));
      logInfo("providers", `删除提供商：${provider.id}`);
      notifyInfo(`已删除提供商「${provider.name}」`);
    } catch (error) {
      const message = getErrorMessage(error);
      logError("providers", `删除提供商失败：${provider.id} ${message}`);
      notifyError(message);
    }
  };

  return (
    <div class="flex w-full flex-col gap-5">
      <header class="flex flex-col">
        <h2 class="text-[18px] font-bold leading-7 text-foreground">提供商</h2>
        <p class="mt-0.5 text-sm text-muted-foreground">管理模型服务提供商</p>
      </header>
      <Button
        variant="outline"
        onClick={() => setEditingProvider(null)}
        class="h-9 w-full gap-1.5 px-3.5 text-sm"
      >
        <PlusIcon class="h-4 w-4" />
        新增提供商
      </Button>
      <section class="flex flex-col">
        <h3 class="mb-2 text-sm font-semibold leading-5 text-foreground">已连接的提供商</h3>
        <div class="overflow-hidden rounded-[4px] border border-border bg-card shadow-soft">
          <Switch>
            <Match when={loading()}>
              <div class="flex h-16 items-center justify-center text-sm text-muted-foreground">
                加载中...
              </div>
            </Match>
            <Match when={loadError()}>
              <div class="flex min-h-16 items-center justify-center px-4 py-3 text-sm text-destructive">
                {loadError()}
              </div>
            </Match>
            <Match when={providers().length === 0}>
              <div class="flex h-16 items-center justify-center text-sm text-muted-foreground">
                暂无提供商
              </div>
            </Match>
            <Match when={providers().length > 0}>
              <For each={providers()}>
                {(provider, index) => (
                  <ProviderListItem
                    provider={provider}
                    divided={index() > 0}
                    onEdit={() => setEditingProvider(provider)}
                  />
                )}
              </For>
            </Match>
          </Switch>
        </div>
      </section>
      <Show when={editingProvider() !== undefined}>
        <ProviderConfigModal
          provider={editingProvider() ?? null}
          existingProviders={providers()}
          onClose={() => setEditingProvider(undefined)}
          onSaved={handleSaved}
          onRequestDelete={(provider) => void handleRequestDelete(provider)}
        />
      </Show>
    </div>
  );
};
