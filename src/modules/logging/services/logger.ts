import { isTauriRuntime } from "@/shared/lib/backend";
import type { LogLevel } from "../types/logging.types";

export type LogEntry = {
  timestamp: number;
  level: LogLevel;
  scope: string;
  message: string;
};

const HISTORY_LIMIT = 300;
const history: LogEntry[] = [];

const REDACT_PATTERNS: Array<[RegExp, string]> = [
  [/\bsk-[A-Za-z0-9_-]{6,}/g, "sk-***"],
  [/\b(Bearer)\s+[^\s"',;)\]}]+/gi, "$1 ***"],
  [/\b(api[_-]?key)\s*[:=]\s*["']?[^\s"',;)\]}]+/gi, "$1=***"],
];

export const redactLogText = (text: string) => {
  let result = text;

  for (const [pattern, replacement] of REDACT_PATTERNS) {
    result = result.replace(pattern, replacement);
  }

  return result;
};

export const getLogEntries = () => history.slice();

const consoleWrite = (level: LogLevel, scope: string, message: string) => {
  const writer = level === "error" ? console.error : level === "warn" ? console.warn : console.log;
  writer(`[${level.toUpperCase()}] [${scope}] ${message}`);
};

const writeLog = (level: LogLevel, scope: string, message: string) => {
  const raw = message.trim();

  if (!raw) {
    return;
  }

  const text = redactLogText(raw);
  history.push({ timestamp: Date.now(), level, scope, message: text });

  if (history.length > HISTORY_LIMIT) {
    history.splice(0, history.length - HISTORY_LIMIT);
  }

  if (!isTauriRuntime()) {
    consoleWrite(level, scope, text);
    return;
  }

  void import("@tauri-apps/api/core")
    .then(({ invoke }) => invoke("append_log", { level, scope, message: text }))
    .catch(() => undefined);
};

export const logDebug = (scope: string, message: string) => writeLog("debug", scope, message);

export const logInfo = (scope: string, message: string) => writeLog("info", scope, message);

export const logWarn = (scope: string, message: string) => writeLog("warn", scope, message);

export const logError = (scope: string, message: string) => writeLog("error", scope, message);
