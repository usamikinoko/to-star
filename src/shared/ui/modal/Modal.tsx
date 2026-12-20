import { Dialog as KobalteDialog } from "@kobalte/core/dialog";
import { Show, type JSX, type ParentProps } from "solid-js";
import { cn } from "@/shared/lib/utils";
import { CloseIcon } from "@/shared/ui/icons/AppIcons";

type ModalProps = ParentProps<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  class?: string;
  footerLeft?: JSX.Element;
  footerRight?: JSX.Element;
}>;

export const Modal = (props: ModalProps) => (
  <KobalteDialog open={props.open} onOpenChange={props.onOpenChange}>
    <KobalteDialog.Portal>
      <KobalteDialog.Overlay class="fixed inset-0 z-50 bg-black/30 dark:bg-black/60" />
      <KobalteDialog.Content
        class={cn(
          "fixed left-1/2 top-1/2 z-50 flex max-h-[86vh] w-[calc(100vw-32px)] max-w-[760px] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-[4px] border border-border bg-card text-card-foreground shadow-floating outline-none",
          props.class,
        )}
      >
        <div class="flex h-11 shrink-0 items-center justify-between gap-3 border-b border-border px-4">
          <KobalteDialog.Title class="truncate text-sm font-semibold text-foreground">
            {props.title}
          </KobalteDialog.Title>
          <KobalteDialog.CloseButton
            aria-label="关闭"
            class="flex h-7 w-7 items-center justify-center rounded-[4px] text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/30"
          >
            <CloseIcon class="h-3.5 w-3.5" />
          </KobalteDialog.CloseButton>
        </div>
        <div class="min-h-0 flex-1 overflow-y-auto px-4 py-4">{props.children}</div>
        <Show when={props.footerLeft || props.footerRight}>
          <div class="flex shrink-0 items-center justify-between gap-3 border-t border-border px-4 py-3">
            <div>{props.footerLeft}</div>
            <div class="ml-auto flex items-center gap-2">
              {props.footerRight}
            </div>
          </div>
        </Show>
      </KobalteDialog.Content>
    </KobalteDialog.Portal>
  </KobalteDialog>
);
