import { DropdownMenu as KobalteDropdownMenu } from "@kobalte/core/dropdown-menu";
import { For, Show } from "solid-js";
import { cn } from "@/shared/lib/utils";
import { CheckIcon } from "@/shared/ui/icons/AgentIcons";
import { ChevronDownIcon } from "@/shared/ui/icons/AppIcons";

export type SelectFieldOption = {
  value: string;
  label: string;
  disabled?: boolean;
};

type SelectFieldProps = {
  value: string;
  options: SelectFieldOption[];
  onChange: (value: string) => void;
  ariaLabel: string;
  disabled?: boolean;
  class?: string;
};

export const SelectField = (props: SelectFieldProps) => {
  const selected = () => props.options.find((option) => option.value === props.value);

  return (
    <KobalteDropdownMenu gutter={4}>
      <KobalteDropdownMenu.Trigger
        type="button"
        disabled={props.disabled}
        aria-label={props.ariaLabel}
        class={cn(
          "flex h-9 w-full items-center justify-between gap-2 rounded-[4px] border border-border bg-card px-3 text-left text-[13px] leading-5 text-foreground outline-none transition-colors hover:border-input focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/15 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground data-[expanded]:border-ring data-[expanded]:ring-2 data-[expanded]:ring-ring/15",
          props.class,
        )}
      >
        <span class="min-w-0 flex-1 truncate">{selected()?.label ?? ""}</span>
        <ChevronDownIcon class="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
      </KobalteDropdownMenu.Trigger>
      <KobalteDropdownMenu.Portal>
        <KobalteDropdownMenu.Content
          data-slot="dropdown-content"
          class="z-50 max-h-60 min-w-[var(--kb-popper-anchor-width)] overflow-y-auto rounded-[4px] border border-border bg-popover p-1 text-popover-foreground shadow-floating outline-none"
        >
          <KobalteDropdownMenu.Group>
            <For each={props.options}>
              {(option) => (
                <KobalteDropdownMenu.Item
                  disabled={option.disabled}
                  class="flex h-8 cursor-default select-none items-center gap-2 rounded-[4px] px-3 text-[13px] leading-5 text-foreground outline-none transition-colors data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground"
                  onSelect={() => props.onChange(option.value)}
                >
                  <span class="min-w-0 flex-1 truncate">{option.label}</span>
                  <Show when={option.value === props.value}>
                    <CheckIcon class="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  </Show>
                </KobalteDropdownMenu.Item>
              )}
            </For>
          </KobalteDropdownMenu.Group>
        </KobalteDropdownMenu.Content>
      </KobalteDropdownMenu.Portal>
    </KobalteDropdownMenu>
  );
};
