import { For, Show } from "solid-js";
import { Button } from "@/shared/ui/button";
import { PlusIcon } from "@/shared/ui/icons/ActionIcons";
import type {
  ModelRowErrors,
  ModelTestState,
  ProviderModelFormItem,
} from "../types/provider.types";
import { ProviderModelRow } from "./ProviderModelRow";

type ProviderModelsSectionProps = {
  models: ProviderModelFormItem[];
  errors: Record<string, ModelRowErrors>;
  generalError?: string;
  fetchError?: string;
  fetchingModels: boolean;
  testStates: Record<string, ModelTestState>;
  onFetchModels: () => void;
  onAddModel: () => void;
  onRemoveModel: (key: string) => void;
  onModelChange: (key: string, patch: Partial<ProviderModelFormItem>) => void;
  onTestModel: (key: string) => void;
};

export const ProviderModelsSection = (props: ProviderModelsSectionProps) => (
  <section class="flex flex-col">
    <div class="flex items-center justify-between gap-3">
      <h3 class="text-sm font-semibold leading-5 text-foreground">模型选择</h3>
      <button
        type="button"
        disabled={props.fetchingModels}
        onClick={props.onFetchModels}
        class="h-7 rounded-[4px] px-1.5 text-sm font-medium text-primary outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/30 disabled:pointer-events-none disabled:opacity-50"
      >
        {props.fetchingModels ? "获取中..." : "获取可用模型"}
      </button>
    </div>
    <Show when={props.fetchError || props.generalError}>
      <p class="mt-1.5 text-sm leading-5 text-destructive">
        {props.fetchError ?? props.generalError}
      </p>
    </Show>
    <div class="mt-3 flex flex-col gap-2.5">
      <For each={props.models}>
        {(model) => (
          <ProviderModelRow
            model={model}
            errors={props.errors[model.key]}
            testState={props.testStates[model.key]}
            onFieldChange={(patch) => props.onModelChange(model.key, patch)}
            onRemove={() => props.onRemoveModel(model.key)}
            onTest={() => props.onTestModel(model.key)}
          />
        )}
      </For>
    </div>
    <Button
      variant="outline"
      onClick={props.onAddModel}
      class="mt-3 h-9 w-full gap-1.5 border-dashed text-sm"
    >
      <PlusIcon class="h-4 w-4" />
      添加模型
    </Button>
  </section>
);
