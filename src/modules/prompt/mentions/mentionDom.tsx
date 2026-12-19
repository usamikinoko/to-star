import { render, Dynamic } from "solid-js/web";
import { EXTENSION_META } from "@/modules/extensions/config/extensionKinds";
import type { MentionOption } from "./mentionTypes";

export const createMentionChip = (option: MentionOption) => {
  const chip = document.createElement("span");
  chip.contentEditable = "false";
  chip.dataset.mentionId = option.id;
  chip.dataset.mentionKind = option.kind;
  chip.className =
    "mx-0.5 inline-flex h-[18px] max-w-[180px] select-none items-center gap-1 rounded-[3px] border border-border bg-muted px-1 align-middle text-[11px] leading-none text-foreground";

  const icon = document.createElement("span");
  icon.className = "inline-flex h-3 w-3 shrink-0 items-center justify-center";
  render(
    () => <Dynamic component={EXTENSION_META[option.kind].icon} class="h-3 w-3" />,
    icon,
  );
  chip.appendChild(icon);

  const label = document.createElement("span");
  label.className = "truncate font-mono text-[10.5px]";
  label.textContent = option.id;
  chip.appendChild(label);

  return chip;
};

export const serializeEditor = (editor: HTMLElement) => {
  const parts: string[] = [];

  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      parts.push(node.textContent ?? "");
      return;
    }

    if (!(node instanceof HTMLElement)) {
      return;
    }

    if (node.dataset.mentionId) {
      parts.push(`@${node.dataset.mentionId}`);
      return;
    }

    if (node.tagName === "BR") {
      parts.push("\n");
      return;
    }

    const block = node !== editor && (node.tagName === "DIV" || node.tagName === "P");

    if (block && parts.length > 0 && !parts[parts.length - 1].endsWith("\n")) {
      parts.push("\n");
    }

    node.childNodes.forEach(walk);

    if (block) {
      parts.push("\n");
    }
  };

  editor.childNodes.forEach(walk);
  return parts.join("").replace(/\u00a0/g, " ").replace(/\n+$/, "");
};
