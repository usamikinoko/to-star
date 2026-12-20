import { createSignal, onMount, Show } from "solid-js";
import { logError } from "@/modules/logging/services/logger";
import { notifyError, notifyInfo } from "@/modules/message/state/messageStore";
import { getErrorMessage, isTauriRuntime } from "@/shared/lib/backend";
import { Button } from "@/shared/ui/button";
import { askConfirm } from "@/shared/ui/confirm";
import { UploadIcon } from "@/shared/ui/icons/AgentIcons";
import { settingsStyles } from "@/modules/settings/styles/settingsStyles";
import { BackupInspectionCard } from "./BackupInspectionCard";
import {
  createBackup,
  getBackupOverview,
  inspectBackup,
  restoreBackup,
  triggerBackupDownload,
} from "../services/backupService";
import type { BackupCreateResult, BackupInspection } from "../types/backup.types";

const MAX_FILE_BYTES = 32 * 1024 * 1024;

export const BackupSettings = () => {
  const [overview, setOverview] = createSignal<BackupInspection | null>(null);
  const [overviewLoading, setOverviewLoading] = createSignal(true);
  const [payload, setPayload] = createSignal("");
  const [inspection, setInspection] = createSignal<BackupInspection | null>(null);
  const [lastBackup, setLastBackup] = createSignal<BackupCreateResult | null>(null);
  const [creating, setCreating] = createSignal(false);
  const [inspecting, setInspecting] = createSignal(false);
  const [restoring, setRestoring] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  let fileInput: HTMLInputElement | undefined;

  onMount(async () => {
    try {
      setOverview(await getBackupOverview());
    } catch (cause) {
      logError("backup", `读取数据概览失败：${getErrorMessage(cause)}`);
    } finally {
      setOverviewLoading(false);
    }
  });

  const handleCreate = async () => {
    if (creating()) {
      return;
    }

    setCreating(true);

    try {
      const result = await createBackup();
      setLastBackup(result);
      setOverview(result.inspection);
      triggerBackupDownload(result);
      notifyInfo(
        isTauriRuntime() ? `已创建备份：${result.path}` : `已下载备份 ${result.filename}`,
      );
    } catch (cause) {
      const message = getErrorMessage(cause);
      logError("backup", `创建备份失败：${message}`);
      notifyError(message);
    } finally {
      setCreating(false);
    }
  };

  const runInspect = async (value: string) => {
    if (!value.trim() || inspecting()) {
      return;
    }

    setInspecting(true);
    setInspection(null);
    setError(null);

    try {
      setInspection(await inspectBackup(value));
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setInspecting(false);
    }
  };

  const loadFile = async (file: File | undefined) => {
    if (!file) {
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      setError("备份文件超过 32MB 上限");
      return;
    }

    try {
      const text = await file.text();
      setPayload(text);
      setInspection(null);
      setError(null);
      await runInspect(text);
    } catch (cause) {
      setError(getErrorMessage(cause));
    }
  };

  const handleRestore = async () => {
    const current = inspection();

    if (!current || restoring()) {
      return;
    }

    const confirmed = await askConfirm({
      title: "恢复本地备份",
      message:
        "恢复备份会覆盖当前本地配置、会话记录与扩展数据，且不可撤销。确认继续？",
      confirmText: "恢复备份",
      danger: true,
    });

    if (!confirmed) {
      return;
    }

    setRestoring(true);
    setError(null);

    try {
      await restoreBackup(payload());
      notifyInfo("已恢复备份，正在重新加载应用...");
      window.setTimeout(() => window.location.reload(), 450);
    } catch (cause) {
      const message = getErrorMessage(cause);
      setError(message);
      logError("backup", `恢复备份失败：${message}`);
      notifyError(message);
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div class={settingsStyles.page}>
      <header class={settingsStyles.header}>
        <h2 class={settingsStyles.pageTitle}>数据与备份</h2>
        <p class={settingsStyles.pageSubtitle}>备份、迁移与恢复本地配置、会话与扩展数据</p>
      </header>

      <section class={settingsStyles.section}>
        <h3 class={settingsStyles.sectionTitle}>本地数据概览</h3>
        <div class={settingsStyles.card}>
          <Show
            when={!overviewLoading()}
            fallback={<div class={settingsStyles.emptyState}>加载中...</div>}
          >
            <div class="grid grid-cols-4 divide-x divide-border">
              <div class="flex flex-col gap-1 px-4 py-3">
                <span class={settingsStyles.description}>提供商</span>
                <span class="text-[16px] font-semibold leading-6 tabular-nums text-foreground">
                  {overview()?.providerCount ?? 0}
                </span>
              </div>
              <div class="flex flex-col gap-1 px-4 py-3">
                <span class={settingsStyles.description}>会话</span>
                <span class="text-[16px] font-semibold leading-6 tabular-nums text-foreground">
                  {overview()?.sessionCount ?? 0}
                </span>
              </div>
              <div class="flex flex-col gap-1 px-4 py-3">
                <span class={settingsStyles.description}>扩展</span>
                <span class="text-[16px] font-semibold leading-6 tabular-nums text-foreground">
                  {overview()?.extensionCount ?? 0}
                </span>
              </div>
              <div class="flex flex-col gap-1 px-4 py-3">
                <span class={settingsStyles.description}>快捷键</span>
                <span class="text-[16px] font-semibold leading-6 tabular-nums text-foreground">
                  {overview()?.shortcutCount ?? 0}
                </span>
              </div>
            </div>
          </Show>
        </div>
      </section>

      <section class={settingsStyles.section}>
        <h3 class={settingsStyles.sectionTitle}>创建备份</h3>
        <div class={settingsStyles.card}>
          <div class={settingsStyles.cardRow}>
            <div class="flex min-w-0 flex-col gap-1">
              <span class={settingsStyles.label}>导出完整本地备份</span>
              <span class={settingsStyles.description}>
                包含配置、会话与扩展；可能包含 API Key，请妥善保管备份文件
              </span>
            </div>
            <Button
              disabled={creating()}
              class={`${settingsStyles.button} shrink-0`}
              onClick={() => void handleCreate()}
            >
              {creating() ? "创建中..." : "创建备份"}
            </Button>
          </div>
          <Show when={lastBackup()}>
            {(result) => (
              <div class="mx-4 mb-3 flex items-center justify-between gap-3 rounded-[4px] bg-muted/40 px-3 py-2">
                <span class="min-w-0 break-all font-mono text-[12px] leading-4 text-muted-foreground">
                  {isTauriRuntime() ? result().path : result().filename}
                </span>
                <Show when={!isTauriRuntime()}>
                  <button
                    type="button"
                    class="inline-flex h-8 shrink-0 items-center rounded-[4px] px-3 text-[13px] text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40"
                    onClick={() => triggerBackupDownload(result())}
                  >
                    再次下载
                  </button>
                </Show>
              </div>
            )}
          </Show>
        </div>
      </section>

      <section class={settingsStyles.section}>
        <h3 class={settingsStyles.sectionTitle}>导入与恢复</h3>
        <div class="flex flex-col gap-4 rounded-[4px] border border-border bg-card p-4 shadow-soft">
          <p class={settingsStyles.description}>
            支持当前备份格式与旧版数据迁移，恢复前会先校验格式、数量和配置边界。
          </p>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            class="hidden"
            onChange={(event) => {
              const input = event.currentTarget;
              void loadFile(input.files?.[0]).finally(() => {
                input.value = "";
              });
            }}
          />
          <Button
            variant="outline"
            disabled={inspecting() || restoring()}
            class="h-9 w-full justify-start gap-2 px-4 text-[13px]"
            onClick={() => fileInput?.click()}
          >
            <UploadIcon class="h-4 w-4" />
            <span>选择备份文件</span>
          </Button>
          <textarea
            value={payload()}
            disabled={inspecting() || restoring()}
            spellcheck={false}
            placeholder="或粘贴备份 JSON 内容"
            onInput={(event) => {
              setPayload(event.currentTarget.value);
              setInspection(null);
              setError(null);
            }}
            class={`${settingsStyles.textarea} min-h-[192px] font-mono placeholder:font-sans`}
          />
          <Show when={inspection()}>
            {(current) => <BackupInspectionCard inspection={current()} />}
          </Show>
          <Show when={error()}>
            <p class="text-[13px] leading-5 text-destructive">{error()}</p>
          </Show>
          <div class="flex items-center justify-end gap-2">
            <Button
              variant="outline"
              disabled={inspecting() || restoring() || !payload().trim()}
              class={settingsStyles.button}
              onClick={() => void runInspect(payload())}
            >
              {inspecting() ? "校验中..." : "校验备份"}
            </Button>
            <Button
              variant="destructive"
              disabled={inspecting() || restoring() || !inspection()}
              class={settingsStyles.button}
              onClick={() => void handleRestore()}
            >
              {restoring() ? "恢复中..." : "恢复备份"}
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
};
