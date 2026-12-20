import { createMemo, createSignal, Show } from "solid-js";
import { getErrorMessage } from "@/shared/lib/backend";
import { Button } from "@/shared/ui/button";
import { Modal } from "@/shared/ui/modal";
import { EXTENSION_META } from "../config/extensionKinds";
import { extensionStore } from "../state/extensionStore";
import type { ExtensionItem, ExtensionKind } from "../types/extension.types";

const inputClass =
  "w-full rounded-[4px] border border-border bg-card px-3 text-[13px] leading-5 text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-ring focus:ring-2 focus:ring-ring/15";

const labelClass = "text-[13px] font-medium leading-5 text-foreground";

type ExtensionEditorDialogProps = {
  kind: ExtensionKind;
  item: ExtensionItem | null;
  existingIds: string[];
  onClose: () => void;
  onSaved: (item: ExtensionItem) => void;
};

export const ExtensionEditorDialog = (props: ExtensionEditorDialogProps) => {
  const meta = () => EXTENSION_META[props.kind];
  const isPrompt = () => props.kind === "prompt";
  const [id, setId] = createSignal(props.item?.id ?? "");
  const [name, setName] = createSignal(props.item?.name ?? "");
  const [description, setDescription] = createSignal(props.item?.description ?? "");
  const [content, setContent] = createSignal(props.item?.content ?? "");
  const [error, setError] = createSignal<string | null>(null);
  const [saving, setSaving] = createSignal(false);

  const stats = createMemo(() => {
    const raw = content();
    const trimmed = raw.trim();
    const words = trimmed ? trimmed.split(/\s+/).filter(Boolean).length : 0;
    return { words, chars: raw.length };
  });

  const validate = () => {
    const nextId = id().trim();

    if (!nextId) {
      return "ID 不能为空";
    }

    if (!/^[a-z0-9_-]+$/.test(nextId)) {
      return "ID 仅支持小写字母、数字、短横杠和下划线";
    }

    if (nextId !== props.item?.id && props.existingIds.includes(nextId)) {
      return `ID 已存在：${nextId}`;
    }

    if (!name().trim()) {
      return "名称不能为空";
    }

    if (!content().trim()) {
      return "内容不能为空";
    }

    return null;
  };

  const submit = async () => {
    const problem = validate();

    if (problem) {
      setError(problem);
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const saved = await extensionStore.save(
        props.kind,
        {
          id: id().trim(),
          name: name().trim(),
          description: description().trim(),
          content: content(),
        },
        props.item?.id,
      );
      props.onSaved(saved);
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setSaving(false);
    }
  };

  const handleOpenChange = (open: boolean) => {
    if (!open && !saving()) {
      props.onClose();
    }
  };

  return (
    <Modal
      open={true}
      onOpenChange={handleOpenChange}
      title={`${props.item ? "编辑" : "新增"}${meta().dialogTitle}`}
      class="max-w-[560px]"
      footerRight={
        <>
          <Button
            variant="outline"
            disabled={saving()}
            onClick={props.onClose}
            class="h-8 px-4 text-[13px]"
          >
            取消
          </Button>
          <Button disabled={saving()} onClick={() => void submit()} class="h-8 px-4 text-[13px]">
            {saving() ? "保存中..." : "确认"}
          </Button>
        </>
      }
    >
      <Show when={error()}>
        <div class="mb-4 rounded-[4px] border border-destructive/30 bg-destructive/5 px-4 py-3 text-[13px] leading-5 text-destructive">
          {error()}
        </div>
      </Show>
      <div class="flex flex-col gap-4">
        <div class="grid grid-cols-2 gap-4">
          <label class="flex min-w-0 flex-col gap-2">
            <span class={labelClass}>{isPrompt() ? "Prompt ID" : `${meta().label} ID`}</span>
            <input
              value={id()}
              spellcheck={false}
              autocomplete="off"
              placeholder={isPrompt() ? "code-review" : "my-extension"}
              onInput={(event) => {
                setError(null);
                setId(event.currentTarget.value);
              }}
              class={`${inputClass} h-9`}
            />
          </label>
          <label class="flex min-w-0 flex-col gap-2">
            <span class={labelClass}>{isPrompt() ? "展示名称" : "名称"}</span>
            <input
              value={name()}
              spellcheck={false}
              autocomplete="off"
              placeholder={isPrompt() ? "代码审查" : "展示名称"}
              onInput={(event) => {
                setError(null);
                setName(event.currentTarget.value);
              }}
              class={`${inputClass} h-9`}
            />
          </label>
        </div>
        <Show when={!isPrompt()}>
          <label class="flex min-w-0 flex-col gap-2">
            <span class={labelClass}>描述</span>
            <input
              value={description()}
              spellcheck={false}
              autocomplete="off"
              placeholder="简要说明用途"
              onInput={(event) => setDescription(event.currentTarget.value)}
              class={`${inputClass} h-9`}
            />
          </label>
        </Show>
        <label class="flex min-w-0 flex-col gap-2">
          <span class={labelClass}>{meta().contentLabel}</span>
          <textarea
            value={content()}
            spellcheck={false}
            placeholder={meta().contentPlaceholder}
            onInput={(event) => {
              setError(null);
              setContent(event.currentTarget.value);
            }}
            class={`${inputClass} min-h-[192px] resize-none px-3 py-2 leading-5`}
          />
          <div class="flex items-center text-[13px] leading-5 tabular-nums text-muted-foreground">
            <span>
              {stats().words} words · {stats().chars} 字符
            </span>
          </div>
        </label>
      </div>
    </Modal>
  );
};
