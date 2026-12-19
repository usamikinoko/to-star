import { createSignal } from "solid-js";
import type { ModelConfig, ProviderConfig } from "@/modules/providers/types/provider.types";
import { PROMPT_PLACEHOLDER } from "../config/prompt.config";
import { usePromptConfig } from "../hooks/usePromptConfig";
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
  const config = usePromptConfig();
  let textarea: HTMLTextAreaElement | undefined;

  const canSubmit = () =>
    !props.busy &&
    prompt().trim().length > 0 &&
    Boolean(config.selectedProvider()) &&
    Boolean(config.selectedModel());

  const submit = async () => {
    const provider = config.selectedProvider();
    const model = config.selectedModel();
    const text = prompt().trim();

    if (!canSubmit() || !provider || !model) {
      return;
    }

    setPrompt("");

    try {
      await props.onSubmit({ text, provider, model, thinkingLevel: config.thinkingLevel() });
    } catch {
      setPrompt((previous) => previous || text);
    }
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      void submit();
    }
  };

  return (
    <section class="rounded-[4px] border border-border bg-card shadow-prompt">
      <textarea
        ref={textarea}
        value={prompt()}
        onInput={(event) => setPrompt(event.currentTarget.value)}
        onKeyDown={handleKeyDown}
        autofocus={props.autoFocus}
        aria-label="Prompt"
        placeholder={props.placeholder ?? PROMPT_PLACEHOLDER}
        class="block h-14 w-full resize-none bg-transparent px-4 pb-1 pt-3 text-sm leading-5 text-foreground outline-none placeholder:text-muted-foreground"
      />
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
