import { createSignal, onCleanup } from "solid-js";
import { writeClipboardText } from "@/shared/lib/clipboard";
import { CheckIcon, CopyIcon } from "@/shared/ui/icons/AgentIcons";

type MessageCopyButtonProps = {
  text: string;
  label?: string;
};

export const MessageCopyButton = (props: MessageCopyButtonProps) => {
  const [copied, setCopied] = createSignal(false);
  let timer: number | undefined;

  onCleanup(() => {
    if (timer) {
      window.clearTimeout(timer);
    }
  });

  const copy = async () => {
    if (!(await writeClipboardText(props.text))) {
      return;
    }

    setCopied(true);

    if (timer) {
      window.clearTimeout(timer);
    }

    timer = window.setTimeout(() => setCopied(false), 1400);
  };

  return (
    <button
      type="button"
      aria-label={copied() ? "已复制" : (props.label ?? "复制回答")}
      class="inline-flex h-5 w-5 items-center justify-center rounded-[3px] outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40"
      onClick={() => void copy()}
    >
      {copied() ? <CheckIcon class="h-3 w-3" /> : <CopyIcon class="h-3 w-3" />}
    </button>
  );
};
