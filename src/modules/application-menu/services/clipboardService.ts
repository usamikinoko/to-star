import { readClipboardText, writeClipboardText } from "@/shared/lib/clipboard";

type TextControl = HTMLInputElement | HTMLTextAreaElement;
type Editable = TextControl | HTMLElement;

const TEXT_INPUT_TYPES = new Set(["text", "search", "url", "tel", "password"]);

let active: Editable | null = null;
let savedStart = 0;
let savedEnd = 0;
let savedRange: Range | null = null;
let outsidePointer = false;
let restoreOnClose = false;

const isTextControl = (element: Editable): element is TextControl =>
  element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement;

const isEditable = (target: EventTarget | null): target is Editable => {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  if (target instanceof HTMLInputElement) {
    return !target.disabled && !target.readOnly && TEXT_INPUT_TYPES.has(target.type);
  }

  if (target instanceof HTMLTextAreaElement) {
    return !target.disabled && !target.readOnly;
  }

  return target.isContentEditable;
};

const captureTextSelection = (control: TextControl) => {
  savedStart = control.selectionStart ?? control.value.length;
  savedEnd = control.selectionEnd ?? savedStart;
};

const captureRange = () => {
  if (!active || isTextControl(active)) {
    return;
  }

  const selection = window.getSelection();

  if (!selection || selection.rangeCount === 0) {
    return;
  }

  const range = selection.getRangeAt(0);

  if (!active.contains(range.commonAncestorContainer)) {
    return;
  }

  savedRange = range.cloneRange();
};

const restore = () => {
  if (!active) {
    return;
  }

  active.focus();

  if (isTextControl(active)) {
    const max = active.value.length;

    try {
      active.setSelectionRange(Math.min(savedStart, max), Math.min(savedEnd, max));
    } catch {}
    return;
  }

  const selection = window.getSelection();

  if (!selection) {
    return;
  }

  selection.removeAllRanges();

  if (savedRange && active.contains(savedRange.commonAncestorContainer)) {
    selection.addRange(savedRange);
    return;
  }

  const range = document.createRange();
  range.selectNodeContents(active);
  range.collapse(false);
  selection.addRange(range);
};

const emitInput = (target: Editable, inputType: string, data: string | null) => {
  target.dispatchEvent(new InputEvent("input", { bubbles: true, inputType, data }));
};

const selectedText = () => {
  if (!active) {
    return "";
  }

  if (isTextControl(active)) {
    return active.value.slice(savedStart, savedEnd);
  }

  return savedRange?.toString() ?? "";
};

const writeClipboard = async (text: string) => {
  if (await writeClipboardText(text)) {
    return true;
  }

  restore();
  return document.execCommand("copy");
};

const readClipboard = readClipboardText;

const replaceTextControl = (control: TextControl, text: string, start: number, end: number) => {
  control.focus();
  control.setRangeText(text, start, end, "end");
  savedStart = control.selectionStart ?? start + text.length;
  savedEnd = control.selectionEnd ?? savedStart;
  emitInput(control, text ? "insertText" : "deleteByCut", text || null);
};

const insertContentEditable = (text: string) => {
  if (!active || isTextControl(active)) {
    return;
  }

  restore();

  if (!document.execCommand("insertText", false, text)) {
    const selection = window.getSelection();
    const range = selection?.rangeCount ? selection.getRangeAt(0) : null;

    if (!range || !selection) {
      return;
    }

    range.deleteContents();
    const node = document.createTextNode(text);
    range.insertNode(node);
    range.setStartAfter(node);
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);
    emitInput(active, "insertText", text);
  }

  captureRange();
};

const deleteContentEditable = () => {
  if (!active || isTextControl(active)) {
    return;
  }

  restore();

  if (!document.execCommand("delete")) {
    savedRange?.deleteContents();
    emitInput(active, "deleteByCut", null);
  }

  captureRange();
};

export const restoreFocusOnClose = (event: Event) => {
  if (!restoreOnClose) {
    return;
  }

  restoreOnClose = false;

  if (!active) {
    return;
  }

  event.preventDefault();
  queueMicrotask(restore);
};

export const copySelection = async () => {
  if (!active) {
    return;
  }

  restoreOnClose = true;
  const text = selectedText();

  if (!text) {
    restore();
    return;
  }

  restore();
  await writeClipboard(text);
  restore();
};

export const cutSelection = async () => {
  if (!active) {
    return;
  }

  restoreOnClose = true;
  const text = selectedText();

  if (!text) {
    restore();
    return;
  }

  if (isTextControl(active)) {
    const start = savedStart;
    const end = savedEnd;
    restore();

    if (!(await writeClipboard(text))) {
      restore();
      return;
    }

    replaceTextControl(active, "", start, end);
    return;
  }

  if (!(await writeClipboard(text))) {
    restore();
    return;
  }

  deleteContentEditable();
};

export const pasteSelection = async () => {
  if (!active) {
    return;
  }

  restoreOnClose = true;
  const target = active;
  const start = savedStart;
  const end = savedEnd;
  let text = "";

  try {
    text = await readClipboard();
  } catch {
    restore();
    return;
  }

  if (!text || active !== target) {
    return;
  }

  restore();

  if (isTextControl(target)) {
    replaceTextControl(target, text, start, end);
    return;
  }

  insertContentEditable(text);
};

const captureSelection = () => {
  if (!active) {
    return;
  }

  if (isTextControl(active)) {
    captureTextSelection(active);
  } else {
    captureRange();
  }
};

if (typeof document !== "undefined") {
  document.addEventListener("focusin", (event) => {
    if (!isEditable(event.target)) {
      return;
    }

    active = event.target;

    if (isTextControl(active)) {
      captureTextSelection(active);
    } else {
      savedRange = null;
      captureRange();
    }
  });

  document.addEventListener(
    "pointerdown",
    (event) => {
      if (!active) {
        return;
      }

      const target = event.target;

      if (target instanceof Node && active.contains(target)) {
        return;
      }

      if (document.activeElement === active) {
        captureSelection();
      }

      outsidePointer = true;
    },
    true,
  );

  document.addEventListener(
    "pointerup",
    () => {
      outsidePointer = false;
    },
    true,
  );

  document.addEventListener("select", captureSelection, true);

  document.addEventListener("selectionchange", () => {
    if (!active || outsidePointer || document.activeElement !== active) {
      return;
    }

    captureSelection();
  });
}
