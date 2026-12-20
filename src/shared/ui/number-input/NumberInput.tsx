import { Show } from "solid-js";
import { cn } from "@/shared/lib/utils";
import { ChevronDownIcon } from "@/shared/ui/icons/AppIcons";

type NumberInputProps = {
  value: string;
  onInput: (value: string) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  id?: string;
  ariaLabel?: string;
  suffix?: string;
  align?: "left" | "right";
  class?: string;
  onBlur?: () => void;
};

const stepPrecision = (step: number) => {
  const text = String(step);
  const dot = text.indexOf(".");
  return dot < 0 ? 0 : text.length - dot - 1;
};

export const NumberInput = (props: NumberInputProps) => {
  const adjust = (direction: 1 | -1) => {
    if (props.disabled) {
      return;
    }

    const step = props.step ?? 1;
    const current = Number(props.value) || 0;
    let next = current + direction * step;

    if (props.min !== undefined) {
      next = Math.max(props.min, next);
    }

    if (props.max !== undefined) {
      next = Math.min(props.max, next);
    }

    const precision = stepPrecision(step);
    next = precision > 0 ? Number(next.toFixed(precision)) : Math.round(next);
    props.onInput(String(next));
  };

  return (
    <div class={cn("relative", props.class)}>
      <input
        id={props.id}
        aria-label={props.ariaLabel}
        type="number"
        min={props.min}
        max={props.max}
        step={props.step}
        disabled={props.disabled}
        value={props.value}
        onInput={(event) => props.onInput(event.currentTarget.value)}
        onBlur={() => props.onBlur?.()}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
        class={cn(
          "no-spin h-9 w-full rounded-[4px] border border-border bg-card pl-3 text-[13px] leading-5 tabular-nums text-foreground outline-none transition-colors focus:border-ring focus:ring-2 focus:ring-ring/15 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground",
          props.align === "right" ? "text-right" : "text-left",
          props.suffix ? "pr-[56px]" : "pr-9",
        )}
      />
      <Show when={props.suffix}>
        <span class="pointer-events-none absolute right-9 top-1/2 -translate-y-1/2 text-[13px] text-muted-foreground">
          {props.suffix}
        </span>
      </Show>
      <div class="absolute bottom-px right-px top-px flex w-7 flex-col overflow-hidden rounded-r-[3px] border-l border-border">
        <button
          type="button"
          tabIndex={-1}
          aria-label="增加数值"
          disabled={props.disabled}
          class="flex flex-1 items-center justify-center border-b border-border text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => adjust(1)}
        >
          <ChevronDownIcon class="h-3 w-3 rotate-180" />
        </button>
        <button
          type="button"
          tabIndex={-1}
          aria-label="减少数值"
          disabled={props.disabled}
          class="flex flex-1 items-center justify-center text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => adjust(-1)}
        >
          <ChevronDownIcon class="h-3 w-3" />
        </button>
      </div>
    </div>
  );
};
