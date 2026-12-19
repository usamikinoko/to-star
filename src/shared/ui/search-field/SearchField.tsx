import { cn } from "@/shared/lib/utils";
import { SearchIcon } from "@/shared/ui/icons/AppIcons";

type SearchFieldProps = {
  value: string;
  onInput: (value: string) => void;
  ariaLabel: string;
  placeholder?: string;
  buttonLabel?: string;
  compact?: boolean;
  class?: string;
};

export const SearchField = (props: SearchFieldProps) => {
  let inputRef: HTMLInputElement | undefined;

  return (
    <div class={cn("relative w-full", props.class)}>
      <button
        type="button"
        aria-label={props.buttonLabel ?? "搜索"}
        onClick={() => inputRef?.focus()}
        class={cn(
          "absolute top-1/2 flex -translate-y-1/2 items-center justify-center rounded-[4px] text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/30",
          props.compact ? "left-0.5 h-7 w-7" : "left-1 h-7 w-7",
        )}
      >
        <SearchIcon class={props.compact ? "h-3.5 w-3.5" : "h-4 w-4"} />
      </button>
      <input
        ref={(element) => {
          inputRef = element;
        }}
        value={props.value}
        onInput={(event) => props.onInput(event.currentTarget.value)}
        aria-label={props.ariaLabel}
        placeholder={props.placeholder}
        class={cn(
          "w-full rounded-[4px] border border-border bg-card text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-ring focus:ring-2 focus:ring-ring/15",
          props.compact ? "h-8 pl-8 pr-2.5 text-[13px]" : "h-9 pl-9 pr-3 text-sm",
        )}
      />
    </div>
  );
};
