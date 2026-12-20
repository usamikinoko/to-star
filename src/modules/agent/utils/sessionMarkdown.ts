import type { AgentMessage, AgentSession } from "../types/agent.types";

const textOf = (message: AgentMessage) => {
  const segments = message.segments
    ?.map((segment) => segment.text.trim())
    .filter(Boolean);

  return segments && segments.length > 0 ? segments.join("\n\n") : message.text.trim();
};

export const sessionToMarkdown = (session: AgentSession) => {
  const lines = [`# ${session.title.trim() || "新会话"}`];

  for (const message of session.messages) {
    const text = textOf(message);

    if (!text) {
      continue;
    }

    lines.push("", message.role === "user" ? "## 用户" : "## 助手", "", text);
  }

  return lines.join("\n");
};
