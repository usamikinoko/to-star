import { Show, type ParentProps } from "solid-js";

type ProviderFormFieldProps = ParentProps<{
  label: string;
  error?: string;
}>;

export const ProviderFormField = (props: ProviderFormFieldProps) => (
  <label class="flex min-w-0 flex-col gap-2">
    <span class="text-[13px] font-medium leading-5 text-foreground">{props.label}</span>
    {props.children}
    <Show when={props.error}>
      <span class="text-[13px] leading-5 text-destructive">{props.error}</span>
    </Show>
  </label>
);
