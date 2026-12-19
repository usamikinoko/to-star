import { createSignal, Show } from "solid-js";
import { getErrorMessage } from "@/shared/lib/backend";
import { Button } from "@/shared/ui/button";
import { Modal } from "@/shared/ui/modal";

type RenameDialogProps = {
  title: string;
  initialValue: string;
  placeholder?: string;
  maxLength?: number;
  onClose: () => void;
  onConfirm: (value: string) => void | Promise<void>;
};

export const RenameDialog = (props: RenameDialogProps) => {
  const [value, setValue] = createSignal(props.initialValue);
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);

  const submit = async () => {
    const next = value().trim();

    if (!next || busy()) {
      return;
    }

    setBusy(true);
    setError(null);

    try {
      await props.onConfirm(next);
      props.onClose();
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={true}
      onOpenChange={(open) => {
        if (!open && !busy()) {
          props.onClose();
        }
      }}
      title={props.title}
      class="max-w-[420px]"
      footerRight={
        <>
          <Button
            variant="outline"
            disabled={busy()}
            onClick={props.onClose}
            class="h-8 px-3.5 text-sm"
          >
            取消
          </Button>
          <Button
            disabled={busy() || !value().trim()}
            onClick={() => void submit()}
            class="h-8 px-3.5 text-sm"
          >
            {busy() ? "保存中..." : "确认"}
          </Button>
        </>
      }
    >
      <div class="flex flex-col gap-2">
        <input
          ref={(el) => {
            queueMicrotask(() => {
              el.focus();
              el.select();
            });
          }}
          value={value()}
          maxLength={props.maxLength ?? 80}
          spellcheck={false}
          autocomplete="off"
          placeholder={props.placeholder}
          onInput={(event) => {
            setError(null);
            setValue(event.currentTarget.value);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              void submit();
            }
          }}
          class="h-9 w-full rounded-[4px] border border-border bg-card px-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-ring focus:ring-2 focus:ring-ring/15"
        />
        <Show when={error()}>
          <p class="text-sm leading-5 text-destructive">{error()}</p>
        </Show>
      </div>
    </Modal>
  );
};
