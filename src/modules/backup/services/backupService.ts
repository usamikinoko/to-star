import { invokeBackend, isTauriRuntime } from "@/shared/lib/backend";
import type { BackupCreateResult, BackupInspection } from "../types/backup.types";
import {
  createBrowserBackupFile,
  getBrowserOverview,
  inspectBrowserBackupPayload,
  restoreBrowserBackupPayload,
} from "./backupBrowser";

export const getBackupOverview = () =>
  invokeBackend<BackupInspection>("backup_overview", undefined, async () => getBrowserOverview());

export const createBackup = () =>
  invokeBackend<BackupCreateResult>("create_backup", undefined, async () =>
    createBrowserBackupFile(),
  );

export const inspectBackup = (payload: string) =>
  invokeBackend<BackupInspection>("inspect_backup", { payload }, async () =>
    inspectBrowserBackupPayload(payload),
  );

export const restoreBackup = (payload: string) =>
  invokeBackend<BackupInspection>("restore_backup", { payload }, async () =>
    restoreBrowserBackupPayload(payload),
  );

export const triggerBackupDownload = (result: BackupCreateResult) => {
  if (isTauriRuntime()) {
    return;
  }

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
