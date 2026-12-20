import type { AgentSessionExport } from "../types/agent.types";

export const downloadSessionExport = (result: AgentSessionExport) => {
  const blob = new Blob([result.content], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = result.filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};
