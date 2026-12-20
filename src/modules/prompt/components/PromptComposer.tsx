import { createMemo, createSignal, onMount, Show } from "solid-js";
import { extensionStore } from "@/modules/extensions/state/extensionStore";
import { uiPreferences } from "@/modules/preferences/state/preferencesStore";
import type { ModelConfig, ProviderConfig } from "@/modules/providers/types/provider.types";
import { PROMPT_PLACEHOLDER } from "../config/prompt.config";
import { usePromptConfig } from "../hooks/usePromptConfig";
import { findMentionTrigger, insertMention } from "../mentions/mentionCursor";
import { createMentionChip, serializeEditor } from "../mentions/mentionDom";
import { useMentionOptions } from "../mentions/mentionOptions";
import type { MentionOption, MentionTrigger } from "../mentions/mentionTypes";
import { MentionMenu } from "./MentionMenu";
import { PromptConfigBar } from "./PromptConfigBar";

export type PromptSubmitPayload = {
  text: string;
  provider: ProviderConfig;
  model: ModelConfig;
  thinkingLevel: string;
};

type PromptComposerProps = {
  busy?: boolean;
  onSubmit: (payload: PromptSubmitPayload) => void | Promise<void>;
  onStop?: () => void;
  placeholder?: string;
  autoFocus?: boolean;
};

export const PromptComposer = (props: PromptComposerProps) => {
  const [prompt, setPrompt] = createSignal("");
  const [trigger, setTrigger] = createSignal<MentionTrigger | null>(null);
  const [active, setActive] = createSignal(0);
  const config = usePromptConfig();
  const mentionOptions = useMentionOptions();
  let editor: HTMLDivElement | undefined;

  onMount(() => {
    void extensionStore.loadAll();
    if (props.autoFocus) {
      editor?.focus();
    }
  });

  const filtered = createMemo(() => mentionOptions.filter(trigger()?.query ?? ""));
  const activeIndex = () =>
    Math.min(active(), Math.max(filtered().length - 1, 0));

  const syncEditor = () => {
    if (!editor) {
      return;
    }

    setPrompt(serializeEditor(editor));
    setTrigger(findMentionTrigger(editor));
    setActive(0);
  };

  const canSubmit = () =>
    !props.busy &&
    prompt().trim().length > 0 &&
    Boolean(config.selectedProvider()) &&
    Boolean(config.selectedModel());

  const submit = async () => {
    const provider = config.selectedProvider();
    const model = config.selectedModel();
    const text = prompt().trim();

    if (!canSubmit() || !provider || !model || !editor) {
      return;
    }

    editor.innerHTML = "";
    setPrompt("");
    setTrigger(null);

    try {
      await props.onSubmit({ text, provider, model, thinkingLevel: config.thinkingLevel() });
    } catch {
      if (!prompt()) {
        editor.textContent = text;
        syncEditor();
      }
    }
  };

  const moveActive = (delta: number) => {
    const total = filtered().length;

    if (total === 0) {
      return;
    }

    setActive((activeIndex() + delta + total) % total);
  };

  const choose = (option: MentionOption | undefined) => {
    const current = trigger();

    if (!option || !current || !editor) {
      setTrigger(null);
      return;
    }

    if (insertMention(editor, current, option, createMentionChip)) {
      syncEditor();
    }
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.isComposing) {
      return;
    }

    const current = trigger();

    if (current) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        moveActive(event.key === "ArrowDown" ? 1 : -1);
        return;
      }

      if (event.key === "Enter" || event.key === "Tab") {
        if (filtered().length > 0) {
          event.preventDefault();
          choose(filtered()[activeIndex()]);
          return;
        }
      }

      if (event.key === "Escape") {
        event.preventDefault();
        setTrigger(null);
        return;
      }

      if (current.query === "" && (event.key === "w" || event.key === "W")) {
        event.preventDefault();
        moveActive(-1);
        return;
      }

      if (current.query === "" && (event.key === "s" || event.key === "S")) {
        event.preventDefault();
        moveActive(1);
        return;
      }
    }

    if (event.key === "Enter") {
      const submitCombo = uiPreferences().enterToSend
        ? !event.shiftKey
        : event.ctrlKey || event.metaKey;

      if (submitCombo) {
        event.preventDefault();
        void submit();
      }
    }
  };

  const handlePaste = (event: ClipboardEvent) => {
    const text = event.clipboardData?.getData("text/plain");

    if (!text || !editor) {
      return;
    }

    event.preventDefault();
    document.execCommand("insertText", false, text);
    queueMicrotask(syncEditor);
  };

  return (
    <section class="relative rounded-[4px] border border-border bg-card shadow-prompt">
      <Show when={trigger()}>
        <MentionMenu
          options={filtered()}
          active={activeIndex()}
          onActive={setActive}
          onSelect={choose}
        />
      </Show>
      <div class="relative">
        <Show when={!prompt()}>
          <span class="pointer-events-none absolute left-4 top-3 text-sm leading-5 text-muted-foreground">
            {props.placeholder ?? PROMPT_PLACEHOLDER}
          </span>
        </Show>
        <div
          ref={editor}
          contentEditable={true}
          role="textbox"
          aria-multiline="true"
          aria-label="Prompt"
          spellcheck={false}
          class="block min-h-14 max-h-40 w-full overflow-y-auto whitespace-pre-wrap break-words bg-transparent px-4 pb-1 pt-3 text-sm leading-5 text-foreground outline-none"
          onInput={syncEditor}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          onBlur={() => setTrigger(null)}
        />
      </div>
      <PromptConfigBar
        config={config}
        busy={props.busy}
        canSubmit={canSubmit()}
        onSubmit={() => void submit()}
        onStop={props.onStop}
      />
    </section>
  );
};
