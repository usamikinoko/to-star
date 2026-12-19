import { For } from "solid-js";
import { cn } from "@/shared/lib/utils";
import { ChevronDownIcon } from "@/shared/ui/icons/AppIcons";
import { API_PROTOCOL_OPTIONS } from "../config/providerOptions";
import { providerInputClass, providerSelectClass } from "../styles/providerFormStyles";
import type {
  ApiProtocol,
  ProviderFormDraft,
  ProviderFormErrors,
} from "../types/provider.types";
import { ProviderFormField } from "./ProviderFormField";

type ProviderFormFieldsProps = {
  draft: ProviderFormDraft;
  errors: ProviderFormErrors;
  idLocked: boolean;
  onFieldChange: (patch: Partial<ProviderFormDraft>) => void;
};

export const ProviderFormFields = (props: ProviderFormFieldsProps) => (
  <div class="grid grid-cols-2 gap-4">
    <ProviderFormField label="Provider ID" error={props.errors.providerId}>
      <input
        value={props.draft.id}
        disabled={props.idLocked}
        spellcheck={false}
        autocomplete="off"
        placeholder="example-provider"
        onInput={(event) => props.onFieldChange({ id: event.currentTarget.value })}
        class={cn(
          providerInputClass,
          props.errors.providerId &&
            "border-destructive focus:border-destructive focus:ring-destructive/15",
        )}
      />
    </ProviderFormField>
    <ProviderFormField label="提供商名称" error={props.errors.name}>
      <input
        value={props.draft.name}
        spellcheck={false}
        autocomplete="off"
        onInput={(event) => props.onFieldChange({ name: event.currentTarget.value })}
        class={cn(
          providerInputClass,
          props.errors.name &&
            "border-destructive focus:border-destructive focus:ring-destructive/15",
        )}
      />
    </ProviderFormField>
    <ProviderFormField label="API 协议">
      <div class="relative">
        <select
          value={props.draft.protocol}
          onChange={(event) =>
            props.onFieldChange({ protocol: event.currentTarget.value as ApiProtocol })
          }
          class={providerSelectClass}
        >
          <For each={API_PROTOCOL_OPTIONS}>
            {(option) => <option value={option.value}>{option.label}</option>}
          </For>
        </select>
        <ChevronDownIcon class="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
      </div>
    </ProviderFormField>
    <ProviderFormField label="API KEY">
      <input
        type="password"
        value={props.draft.apiKey}
        spellcheck={false}
        autocomplete="off"
        placeholder="sk-..."
        onInput={(event) => props.onFieldChange({ apiKey: event.currentTarget.value })}
        class={providerInputClass}
      />
    </ProviderFormField>
    <div class="col-span-2">
      <ProviderFormField label="API 地址" error={props.errors.baseUrl}>
        <input
          value={props.draft.baseUrl}
          spellcheck={false}
          autocomplete="off"
          onInput={(event) => props.onFieldChange({ baseUrl: event.currentTarget.value })}
          class={cn(
            providerInputClass,
            props.errors.baseUrl &&
              "border-destructive focus:border-destructive focus:ring-destructive/15",
          )}
        />
      </ProviderFormField>
    </div>
  </div>
);
