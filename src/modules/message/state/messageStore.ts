import { createSignal } from "solid-js";
import type { MessageItem, MessageLevel } from "../types/message.types";

const AUTO_DISMISS_MS = 3000;
const LEAVE_MS = 200;

const [messages, setMessages] = createSignal<MessageItem[]>([]);
let seq = 0;

export const messageList = messages;

const removeMessage = (id: string) => {
  setMessages((previous) => previous.filter((item) => item.id !== id));
};

export const dismissMessage = (id: string) => {
  let exists = false;

  setMessages((previous) =>
    previous.map((item) => {
      if (item.id !== id || item.leaving) {
        return item;
      }

      exists = true;
      return { ...item, leaving: true };
    }),
  );

  if (!exists) {
    return;
  }

  window.setTimeout(() => removeMessage(id), LEAVE_MS);
};

export const pushMessage = (level: MessageLevel, text: string, durationMs = AUTO_DISMISS_MS) => {
  const body = text.trim();

  if (!body) {
    return;
  }

  const id = `message-${++seq}`;
  setMessages((previous) => [...previous, { id, level, text: body, leaving: false }]);
  window.setTimeout(() => dismissMessage(id), Math.max(durationMs, 0));
};

export const notifyDebug = (text: string) => pushMessage("debug", text);

export const notifyInfo = (text: string) => pushMessage("info", text);

export const notifyWarn = (text: string) => pushMessage("warn", text);

export const notifyError = (text: string) => pushMessage("error", text);
