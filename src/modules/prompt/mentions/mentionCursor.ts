import type { MentionOption, MentionTrigger } from "./mentionTypes";

export const findMentionTrigger = (editor: HTMLElement): MentionTrigger | null => {
  const selection = window.getSelection();

  if (!selection || selection.rangeCount === 0 || !selection.isCollapsed) {
    return null;
  }

  const range = selection.getRangeAt(0);
  const node = range.startContainer;

  if (node.nodeType !== Node.TEXT_NODE || !editor.contains(node)) {
    return null;
  }

  const parent = node.parentElement;

  if (parent?.closest("[data-mention-id]")) {
    return null;
  }

  const text = (node.textContent ?? "").slice(0, range.startOffset);
  const start = text.lastIndexOf("@");

  if (start < 0) {
    return null;
  }

  if (start > 0 && !/\s/.test(text[start - 1])) {
    return null;
  }

  const query = text.slice(start + 1);

  if (query.length > 40 || /\s/.test(query)) {
    return null;
  }

  return {
    node: node as Text,
    start,
    end: range.startOffset,
    query,
  };
};

export const insertMention = (
  editor: HTMLElement,
  trigger: MentionTrigger,
  option: MentionOption,
  createChip: (option: MentionOption) => HTMLElement,
) => {
  if (!trigger.node.isConnected || !editor.contains(trigger.node)) {
    return false;
  }

  const text = trigger.node.data;
  const before = text.slice(0, trigger.start);
  const after = text.slice(trigger.end);
  const parent = trigger.node.parentNode;

  if (!parent) {
    return false;
  }

  const fragment = document.createDocumentFragment();

  if (before) {
    fragment.appendChild(document.createTextNode(before));
  }

  fragment.appendChild(createChip(option));

  const space = document.createTextNode("\u00a0");
  fragment.appendChild(space);

  if (after) {
    fragment.appendChild(document.createTextNode(after));
  }

  parent.replaceChild(fragment, trigger.node);

  const range = document.createRange();
  range.setStart(space, 1);
  range.collapse(true);

  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
  editor.focus();
  return true;
};
