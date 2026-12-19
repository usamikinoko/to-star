export type MessageLevel = "debug" | "info" | "warn" | "error";

export type MessageItem = {
  id: string;
  level: MessageLevel;
  text: string;
  leaving: boolean;
};
