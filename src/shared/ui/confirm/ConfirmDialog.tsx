import { Show } from "solid-js";
import { Button } from "@/shared/ui/button";
import { Modal } from "@/shared/ui/modal";
import { confirmState, settleConfirm } from "./confirmStore";

export const ConfirmDialog = () => {
  const current = () => confirmState();

  return (
    <Modal
      open={Boolean(current())}
      onOpenChange={(open) => {
        if (!open) {
          settleConfirm(false);
        }
      }}
      title={current()?.title ?? "确认"}
      class="max-w-[420px]"
      footerRight={
        <Show when={current()}>
          <Button
            variant="outline"
            class="h-8 px-3.5 text-sm"
            onClick={() => settleConfirm(false)}
          >
            {current()?.cancelText ?? "取消"}
          </Button>
          <Button
            variant={current()?.danger ? "destructive" : "default"}
            class="h-8 px-3.5 text-sm"
            onClick={() => settleConfirm(true)}
          >
            {current()?.confirmText ?? "确认"}
          </Button>
        </Show>
      }
    >
      <p class="whitespace-pre-wrap text-sm leading-6 text-foreground">
        {current()?.message ?? ""}
      </p>
    </Modal>
  );
};
