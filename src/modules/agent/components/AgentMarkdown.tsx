import { createMemo } from "solid-js";
import { renderMarkdown } from "../utils/markdown";

type AgentMarkdownProps = {
  source: string;
};

export const AgentMarkdown = (props: AgentMarkdownProps) => {
  const html = createMemo(() => renderMarkdown(props.source));

  return <div class="ts-md" innerHTML={html()} />;
};
