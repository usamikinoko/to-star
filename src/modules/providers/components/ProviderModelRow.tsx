import { Show } from "solid-js";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { TrashIcon } from "@/shared/ui/icons/ActionIcons";
import { providerInputClass } from "../styles/providerFormStyles";
import type {
  ModelRowErrors,
  ModelTestState,
  ProviderModelFormItem,
} from "../types/provider.types";
import { ProviderFormField } from "./ProviderFormField";

type ProviderModelRowProps = {
  model: ProviderModelFormItem;
  errors?: ModelRowErrors;
  testState?: ModelTestState;
  onFieldChange: (patch: Partial<ProviderModelFormItem>) => void;
  onRemove: () => void;
  onTest: () => void;
};

export const ProviderModelRow = (props: ProviderModelRowProps) => (
  <div class="rounded-[4px] border border-border bg-muted/40 p-3">
    <div class="grid grid-cols-2 gap-3">
      <ProviderFormField label="模型 ID" error={props.errors?.id}>
        <input
          value={props.model.id}
          spellcheck={false}
          autocomplete="off"
          onInput={(event) => props.onFieldChange({ id: event.currentTarget.value })}
          class={cn(
            providerInputClass,
            props.errors?.id &&
              "border-destructive focus:border-destructive focus:ring-destructive/15",
          )}
        />
      </ProviderFormField>
      <ProviderFormField label="显示名称" error={props.errors?.displayName}>
        <input
          value={props.model.displayName}
          spellcheck={false}
          autocomplete="off"
          onInput={(event) => props.onFieldChange({ displayName: event.currentTarget.value })}
          class={cn(
            providerInputClass,
            props.errors?.displayName &&
              "border-destructive focus:border-destructive focus:ring-destructive/15",
          )}
        />
      </ProviderFormField>
      <ProviderFormField label="上下文窗口" error={props.errors?.contextWindow}>
        <div class="relative">
          <input
            type="number"
            min="1"
            step="1"
            value={props.model.contextWindowK}
            onInput={(event) => props.onFieldChange({ contextWindowK: event.currentTarget.value })}
            class={cn(
              providerInputClass,
              "pr-8",
              props.errors?.contextWindow &&
                "border-destructive focus:border-destructive focus:ring-destructive/15",
            )}
          />
          <span class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
            K
          </span>
        </div>
      </ProviderFormField>
      <ProviderFormField label="最大输出 Token" error={props.errors?.maxOutputTokens}>
        <div class="relative">
          <input
            type="number"
            min="1"
            step="1"
            value={props.model.maxOutputTokensK}
            onInput={(event) =>
              props.onFieldChange({ maxOutputTokensK: event.currentTarget.value })
            }
            class={cn(
              providerInputClass,
              "pr-8",
              props.errors?.maxOutputTokens &&
                "border-destructive focus:border-destructive focus:ring-destructive/15",
            )}
          />
          <span class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
            K
          </span>
        </div>
      </ProviderFormField>
    </div>
    <div class="mt-3 flex min-h-8 items-center justify-between gap-3">
      <div class="min-w-0 flex-1 text-sm leading-5">
        <Show when={props.testState?.status === "testing"}>
          <span class="text-muted-foreground">测试中...</span>
        </Show>
        <Show when={props.testState?.status === "success" || props.testState?.status === "error"}>
          <span
            class={cn(
              props.testState?.status === "success" ? "text-emerald-600 dark:text-emerald-400" : "text-destructive",
            )}
          >
            {props.testState?.message}
          </span>
        </Show>
      </div>
      <div class="flex shrink-0 items-center gap-1.5">
        <Button
          variant="outline"
          size="sm"
          disabled={props.testState?.status === "testing"}
          onClick={props.onTest}
          class="h-8 px-3 text-sm"
        >
          测试连接
        </Button>
        <Button
          variant="ghost"
          size="sm"
          aria-label="删除模型"
          onClick={props.onRemove}
          class="h-8 gap-1.5 px-2.5 text-sm text-muted-foreground hover:text-destructive"
        >
          <TrashIcon class="h-3.5 w-3.5" />
          删除
        </Button>
      </div>
    </div>
  </div>
);
