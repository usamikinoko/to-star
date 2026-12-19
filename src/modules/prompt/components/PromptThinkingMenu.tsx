import { For } from "solid-js";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
import { ChevronDownIcon } from "@/shared/ui/icons/AppIcons";

type PromptThinkingMenuProps = {
  options: string[];
  value: string;
  onChange: (value: string) => void;
};

export const PromptThinkingMenu = (props: PromptThinkingMenuProps) => (
  <DropdownMenu placement="bottom-start">
    <DropdownMenuTrigger
      aria-label="思考强度"
      class="h-7 w-auto justify-start gap-1.5 rounded-[4px] px-2 py-0 text-sm font-normal text-foreground"
    >
      <span>{props.value}</span>
      <ChevronDownIcon class="h-3.5 w-3.5" />
    </DropdownMenuTrigger>
    <DropdownMenuContent class="w-40">
      <For each={props.options}>
        {(option) => (
          <DropdownMenuItem class="h-8 text-sm" onSelect={() => props.onChange(option)}>
            {option}
          </DropdownMenuItem>
        )}
      </For>
    </DropdownMenuContent>
  </DropdownMenu>
);
