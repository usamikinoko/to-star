import { isTauriRuntime } from "@/shared/lib/backend";
import type { LogLevel } from "../types/logging.types";

const consoleWrite = (level: LogLevel, scope: string, message: string) => {
  const writer = level === "error" ? console.error : level === "warn" ? console.warn : console.log;
  writer(`[${level.toUpperCase()}] [${scope}] ${message}`);
};

const writeLog = (level: LogLevel, scope: string, message: string) => {
  const text = message.trim();

  if (!text) {
    return;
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
