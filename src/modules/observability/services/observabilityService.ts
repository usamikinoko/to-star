import { getLogEntries, redactLogText } from "@/modules/logging/services/logger";
import { invokeBackend, isTauriRuntime } from "@/shared/lib/backend";

export type LogExportResult = {
  filename: string;
  path: string;
  content: string;
  lineCount: number;
};

const pad = (value: number, length = 2) => String(value).padStart(length, "0");

const formatTimestamp = (timestamp: number) => {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`;
};

const browserLogs = (): LogExportResult => {
  const lines = getLogEntries().map(
    (entry) =>
      `${formatTimestamp(entry.timestamp)} ${entry.level.toUpperCase().padEnd(5)} [${entry.scope}] ${entry.message}`,
  );
  const raw = lines.length > 0 ? `${lines.join("\n")}\n` : "暂无日志\n";
  const content = redactLogText(raw);
  const stamp = Date.now();
  return {
    filename: `to-star-logs-${stamp}.log`,
    path: "",
    content,
    lineCount: content.split("\n").length - 1,
  };
};

export const exportLogs = () =>
  invokeBackend<LogExportResult>("export_logs", undefined, async () => browserLogs());

export const triggerLogDownload = (result: LogExportResult) => {
  if (isTauriRuntime()) {
    return;
  }

  const blob = new Blob([result.content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = result.filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};
