import { cn } from "@/shared/lib/utils";
import { SelectField } from "@/shared/ui/select";
import { API_PROTOCOL_OPTIONS } from "../config/providerOptions";
import { providerInputClass } from "../styles/providerFormStyles";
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
      <SelectField
        ariaLabel="API 协议"
        value={props.draft.protocol}
        options={API_PROTOCOL_OPTIONS}
        onChange={(value) => props.onFieldChange({ protocol: value as ApiProtocol })}
      />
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
