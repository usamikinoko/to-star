import { createSignal, Show } from "solid-js";
import { getErrorMessage } from "@/shared/lib/backend";
import { Button } from "@/shared/ui/button";
import { UploadIcon } from "@/shared/ui/icons/AgentIcons";
import { Modal } from "@/shared/ui/modal";

type ImportSessionDialogProps = {
  onClose: () => void;
  onImport: (payload: string) => void | Promise<void>;
};

const IMPORT_LIMIT_BYTES = 4 * 1024 * 1024;

export const ImportSessionDialog = (props: ImportSessionDialogProps) => {
  const [payload, setPayload] = createSignal("");
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  let fileInput: HTMLInputElement | undefined;

  const loadFile = async (file: File | undefined) => {
    if (!file) {
      return;
    }

    if (file.size > IMPORT_LIMIT_BYTES) {
      setError("导入文件超过 4MB 上限");
      return;
    }

    try {
      setError(null);
      setPayload(await file.text());
    } catch (cause) {
      setError(getErrorMessage(cause));
    }
  };

  const submit = async () => {
    const value = payload().trim();

    if (!value || busy()) {
      return;
    }

    setBusy(true);
    setError(null);

    try {
      await props.onImport(value);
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
      title="导入会话"
      class="max-w-[520px]"
      footerRight={
        <>
          <Button
            variant="outline"
            disabled={busy()}
            onClick={props.onClose}
            class="h-8 px-4 text-[13px]"
          >
            取消
          </Button>
          <Button
            disabled={busy() || !payload().trim()}
            onClick={() => void submit()}
            class="h-8 px-4 text-[13px]"
          >
            {busy() ? "导入中..." : "导入"}
          </Button>
        </>
      }
    >
      <div class="flex flex-col gap-4">
        <p class="text-[13px] leading-5 text-muted-foreground">
          选择导出的 JSON 文件，或直接粘贴导出的会话内容。
        </p>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          class="hidden"
          onChange={(event) => {
            const input = event.currentTarget;
            void loadFile(input.files?.[0]).finally(() => {
              input.value = "";
            });
          }}
        />
        <Button
          variant="outline"
          disabled={busy()}
          class="h-9 w-full justify-start gap-2 px-4 text-[13px]"
          onClick={() => fileInput?.click()}
        >
          <UploadIcon class="h-4 w-4" />
          <span>选择 JSON 文件</span>
        </Button>
        <textarea
          value={payload()}
          disabled={busy()}
          spellcheck={false}
          placeholder="粘贴导出的 JSON 内容"
          onInput={(event) => {
            setError(null);
            setPayload(event.currentTarget.value);
          }}
          class="min-h-[192px] w-full resize-none rounded-[4px] border border-border bg-card px-3 py-2 font-mono text-[12px] leading-5 text-foreground outline-none transition-colors placeholder:font-sans placeholder:text-[13px] placeholder:text-muted-foreground focus:border-ring focus:ring-2 focus:ring-ring/15 disabled:cursor-not-allowed disabled:bg-muted"
        />
        <Show when={error()}>
          <p class="text-[13px] leading-5 text-destructive">{error()}</p>
        </Show>
      </div>
    </Modal>
  );
};
