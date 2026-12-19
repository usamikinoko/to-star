import { Show } from "solid-js";
import { FloatingCard, type FloatingAnchor } from "@/shared/ui/floating-card";
import type { ExtensionItem } from "../types/extension.types";

type ExtensionDetailCardProps = {
  item: ExtensionItem;
  anchor: FloatingAnchor;
  onClose: () => void;
};

export const ExtensionDetailCard = (props: ExtensionDetailCardProps) => (
  <FloatingCard anchor={props.anchor} width={380} onClose={props.onClose}>
    <div class="flex flex-col gap-2.5 px-3.5 py-3">
      <div class="flex flex-wrap items-baseline gap-2">
        <span class="text-sm font-semibold text-foreground">{props.item.name}</span>
        <code class="font-mono text-[10.5px] text-muted-foreground">{props.item.id}</code>
      </div>
      <Show when={props.item.description}>
        <p class="whitespace-pre-wrap break-words text-[11.5px] leading-relaxed text-foreground/80">
          {props.item.description}
        </p>
      </Show>
      <Show when={props.item.content}>
        <div class="flex flex-col gap-1 border-t border-border pt-2">
          <span class="text-[10.5px] text-muted-foreground">内容</span>
          <pre class="max-h-[240px] overflow-y-auto whitespace-pre-wrap break-words rounded-[3px] bg-muted/60 px-2.5 py-2 font-sans text-[11.5px] leading-relaxed text-foreground/85">
            {props.item.content}
          </pre>
        </div>
      </Show>
    </div>
  </FloatingCard>
);
