export type BackupInspection = {
  formatVersion: number;
  createdAt: number;
  migrated: boolean;
  providerCount: number;
  modelCount: number;
  sessionCount: number;
  archivedCount: number;
  messageCount: number;
  extensionCount: number;
  extensionCounts: Record<string, number>;
  shortcutCount: number;
  hasApiKeys: boolean;
};

export type BackupCreateResult = {
  filename: string;
  path: string;
  content: string;
  inspection: BackupInspection;
};
