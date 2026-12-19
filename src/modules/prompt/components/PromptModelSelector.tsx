import {
  createEffect,
  createMemo,
  createSignal,
  For,
  onCleanup,
  Show,
} from "solid-js";
import { Portal } from "solid-js/web";
import type { ModelConfig, ProviderConfig } from "@/modules/providers/types/provider.types";
import { cn } from "@/shared/lib/utils";
import { ChevronDownIcon, ChevronRightIcon } from "@/shared/ui/icons/AppIcons";
import { PROMPT_MODEL_PLACEHOLDER } from "../config/prompt.config";

type PromptModelSelectorProps = {
  providers: ProviderConfig[];
  selectedProvider?: ProviderConfig;
  selectedModel?: ModelConfig;
  onSelect: (provider: ProviderConfig, model: ModelConfig) => void;
};

type PanelPosition = {
  left: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
};

const PANEL_MAX_HEIGHT = 300;
const PANEL_GAP = 6;
const PANEL_MARGIN = 8;

export const PromptModelSelector = (props: PromptModelSelectorProps) => {
  const [open, setOpen] = createSignal(false);
  const [level, setLevel] = createSignal<"providers" | "models">("providers");
  const [activeProviderId, setActiveProviderId] = createSignal<string | null>(null);
  const [providerIndex, setProviderIndex] = createSignal(0);
  const [modelIndex, setModelIndex] = createSignal(0);
  const [position, setPosition] = createSignal<PanelPosition>({
    left: PANEL_MARGIN,
    top: 0,
    maxHeight: PANEL_MAX_HEIGHT,
  });

  let triggerRef: HTMLButtonElement | undefined;
  let panelRef: HTMLDivElement | undefined;

  const activeProvider = createMemo(() =>
    props.providers.find((provider) => provider.id === activeProviderId()),
  );

  const label = createMemo(() => {
    if (!props.selectedProvider || !props.selectedModel) {
      return PROMPT_MODEL_PLACEHOLDER;
    }

    return `${props.selectedProvider.name} / ${props.selectedModel.displayName || props.selectedModel.id}`;
  });

  const panelStyle = createMemo(() => {
    const current = position();

    return {
      left: `${current.left}px`,
      top: current.top === undefined ? "auto" : `${current.top}px`,
      bottom: current.bottom === undefined ? "auto" : `${current.bottom}px`,
      "max-height": `${current.maxHeight}px`,
    };
  });

  const scrollToItem = (kind: "provider" | "model", index: number) => {
    requestAnimationFrame(() => {
      const selector =
        kind === "provider"
          ? `[data-provider-index="${index}"]`
          : `[data-model-index="${index}"]`;
      panelRef?.querySelector<HTMLElement>(selector)?.scrollIntoView({ block: "nearest" });
    });
  };

  const updatePosition = () => {
    if (!triggerRef) {
      return;
    }

    const rect = triggerRef.getBoundingClientRect();
    const estimatedWidth = level() === "models" ? 450 : 194;
    const left = Math.min(
      Math.max(PANEL_MARGIN, rect.left),
      Math.max(PANEL_MARGIN, window.innerWidth - estimatedWidth - PANEL_MARGIN),
    );
    const spaceBelow = window.innerHeight - rect.bottom - PANEL_GAP - PANEL_MARGIN;
    const spaceAbove = rect.top - PANEL_GAP - PANEL_MARGIN;

    if (spaceBelow >= 180 || spaceBelow >= spaceAbove) {
      setPosition({
        left,
        top: rect.bottom + PANEL_GAP,
        maxHeight: Math.min(PANEL_MAX_HEIGHT, Math.max(120, spaceBelow)),
      });
    } else {
      setPosition({
        left,
        bottom: window.innerHeight - rect.top + PANEL_GAP,
        maxHeight: Math.min(PANEL_MAX_HEIGHT, Math.max(120, spaceAbove)),
      });
    }
  };

  const closeMenu = () => {
    setOpen(false);
  };

  const openMenu = () => {
    const currentIndex = props.providers.findIndex(
      (provider) => provider.id === props.selectedProvider?.id,
    );
    setLevel("providers");
    setActiveProviderId(null);
    setProviderIndex(currentIndex >= 0 ? currentIndex : 0);
    setModelIndex(0);
    setOpen(true);
  };

  const openProvider = (provider: ProviderConfig) => {
    const currentModelIndex =
      props.selectedProvider?.id === provider.id
        ? provider.models.findIndex((model) => model.id === props.selectedModel?.id)
        : -1;

    setActiveProviderId(provider.id);
    setModelIndex(currentModelIndex >= 0 ? currentModelIndex : 0);
    setLevel("models");
  };

  const chooseModel = (model: ModelConfig) => {
    const provider = activeProvider();

    if (!provider) {
      return;
    }

    props.onSelect(provider, model);
    closeMenu();
  };

  const moveHighlight = (delta: number) => {
    if (level() === "providers") {
      const count = props.providers.length;

      if (count === 0) {
        return;
      }

      const next = (providerIndex() + delta + count) % count;
      setProviderIndex(next);
      scrollToItem("provider", next);
      return;
    }

    const count = activeProvider()?.models.length ?? 0;

    if (count === 0) {
      return;
    }

    const next = (modelIndex() + delta + count) % count;
    setModelIndex(next);
    scrollToItem("model", next);
  };

  const confirmHighlighted = () => {
    if (level() === "providers") {
      const provider = props.providers[providerIndex()];

      if (provider) {
        openProvider(provider);
      }

      return;
    }

    const provider = activeProvider();
    const model = provider?.models[modelIndex()];

    if (provider && model) {
      chooseModel(model);
    }
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.isComposing) {
      return;
    }

    const key = event.key.toLowerCase();

    if (key === "escape") {
      event.preventDefault();
      event.stopPropagation();

      if (level() === "models") {
        setLevel("providers");
      } else {
        closeMenu();
      }

      return;
    }

    if (event.ctrlKey || event.altKey || event.metaKey) {
      return;
    }

    if (key === "arrowdown" || key === "s") {
      event.preventDefault();
      event.stopPropagation();
      moveHighlight(1);
      return;
    }

    if (key === "arrowup" || key === "w") {
      event.preventDefault();
      event.stopPropagation();
      moveHighlight(-1);
      return;
    }

    if (key === "enter") {
      event.preventDefault();
      event.stopPropagation();
      confirmHighlighted();
      return;
    }

    if (key === "tab") {
      closeMenu();
    }
  };

  const handleWheel = (event: WheelEvent) => {
    if (!event.deltaY) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    moveHighlight(event.deltaY > 0 ? 1 : -1);
  };

  createEffect(() => {
    if (!open()) {
      return;
    }

    level();
    activeProviderId();
    updatePosition();

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;

      if (!target) {
        return;
      }

      if (triggerRef?.contains(target) || panelRef?.contains(target)) {
        return;
      }

      closeMenu();
    };

    const handleResize = () => updatePosition();

    document.addEventListener("pointerdown", handlePointerDown, true);
    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("resize", handleResize);

    onCleanup(() => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("resize", handleResize);
    });
  });

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label="模型选择"
        aria-haspopup="menu"
        aria-expanded={open()}
        onClick={() => (open() ? closeMenu() : openMenu())}
        class={cn(
          "flex h-7 max-w-[420px] items-center gap-1.5 rounded-[4px] px-2 text-sm outline-none transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring/30",
          open() && "bg-accent text-accent-foreground",
        )}
      >
        <span class={cn("truncate", props.selectedModel ? "text-foreground" : "text-muted-foreground")}>
          {label()}
        </span>
        <ChevronDownIcon
          class={cn("h-3.5 w-3.5 shrink-0 transition-transform", open() && "rotate-180")}
        />
      </button>
      <Show when={open()}>
        <Portal>
          <div
            ref={panelRef}
            role="menu"
            aria-label="模型选择"
            onWheel={handleWheel}
            style={panelStyle()}
            class="fixed z-50 flex max-w-[calc(100vw-16px)] overflow-hidden rounded-[4px] border border-border bg-popover text-popover-foreground shadow-floating"
          >
            <div class="flex min-h-0 w-48 shrink-0 flex-col">
              <div class="min-h-0 flex-1 overflow-y-auto p-1">
                <Show
                  when={props.providers.length > 0}
                  fallback={
                    <div class="px-2 py-1.5 text-sm text-muted-foreground">暂无可用模型</div>
                  }
                >
                  <For each={props.providers}>
                    {(provider, index) => (
                      <button
                        type="button"
                        role="menuitem"
                        aria-haspopup="menu"
                        aria-expanded={activeProviderId() === provider.id}
                        data-provider-index={index()}
                        onMouseEnter={() => setProviderIndex(index())}
                        onClick={() => openProvider(provider)}
                        class={cn(
                          "flex h-8 w-full items-center justify-between gap-2 rounded-[4px] px-2 text-left text-sm outline-none transition-colors",
                          providerIndex() === index()
                            ? "bg-accent text-accent-foreground"
                            : "text-foreground",
                        )}
                      >
                        <span class="truncate">{provider.name}</span>
                        <ChevronRightIcon class="h-3.5 w-3.5 shrink-0" />
                      </button>
                    )}
                  </For>
                </Show>
              </div>
            </div>
            <Show when={level() === "models"}>
              <div class="flex min-h-0 w-64 shrink-0 flex-col border-l border-border">
                <div class="shrink-0 truncate px-3 pb-1 pt-2 text-sm font-medium text-muted-foreground">
                  {activeProvider()?.name}
                </div>
                <div class="min-h-0 flex-1 overflow-y-auto p-1 pt-0">
                  <Show
                    when={(activeProvider()?.models.length ?? 0) > 0}
                    fallback={
                      <div class="px-2 py-1.5 text-sm text-muted-foreground">暂无可用模型</div>
                    }
                  >
                    <For each={activeProvider()?.models ?? []}>
                      {(model, index) => {
                        const current = () =>
                          activeProvider()?.id === props.selectedProvider?.id &&
                          model.id === props.selectedModel?.id;

                        return (
                          <button
                            type="button"
                            role="menuitemradio"
                            aria-checked={current()}
                            data-model-index={index()}
                            onMouseEnter={() => setModelIndex(index())}
                            onClick={() => chooseModel(model)}
                            class={cn(
                              "flex h-8 w-full items-center rounded-[4px] px-2 text-left text-sm outline-none transition-colors",
                              modelIndex() === index()
                                ? "bg-accent text-accent-foreground"
                                : current()
                                  ? "font-medium text-foreground"
                                  : "text-muted-foreground",
                            )}
                          >
                            <span class="truncate">{model.displayName || model.id}</span>
                          </button>
                        );
                      }}
                    </For>
                  </Show>
                </div>
              </div>
            </Show>
          </div>
        </Portal>
      </Show>
    </>
  );
};
