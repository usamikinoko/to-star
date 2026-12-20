import { Show } from "solid-js";
import { FloatingCard, type FloatingAnchor } from "@/shared/ui/floating-card";
import type { ExtensionItem } from "../types/extension.types";

type ExtensionDetailCardProps = {
  item: ExtensionItem;
  anchor: FloatingAnchor;
  onClose: () => void;
};

export const ExtensionDetailCard = (props: ExtensionDetailCardProps) => (
  <FloatingCard
    anchor={props.anchor}
    placement="bottom"
    matchAnchorWidth
    maxHeight={480}
    class="scrollbar-hidden"
    onClose={props.onClose}
  >
    <div class="flex flex-col gap-4 px-4 py-3">
      <div class="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
        <span class="min-w-0 truncate text-[13px] font-semibold text-foreground">
          {props.item.name}
        </span>
        <span class="min-w-0 truncate text-[13px] text-muted-foreground">{props.item.id}</span>
      </div>
      <Show when={props.item.description}>
        <p class="whitespace-pre-wrap break-words text-[13px] leading-5 text-foreground/80">
          {props.item.description}
        </p>
      </Show>
      <Show when={props.item.content}>
        <div class="flex flex-col gap-2 border-t border-border pt-3">
          <span class="text-[13px] font-medium text-muted-foreground">内容</span>
          <pre class="whitespace-pre-wrap break-words rounded-[4px] bg-muted/60 px-3 py-2 font-sans text-[13px] leading-5 text-foreground/85">
            {props.item.content}
          </pre>
        </div>
      </Show>
    </div>
  </FloatingCard>
);
