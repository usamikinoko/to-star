import { Show } from "solid-js";
import { cn } from "@/shared/lib/utils";
import type { BackupInspection } from "../types/backup.types";

type BackupInspectionCardProps = {
  inspection: BackupInspection;
};

const formatDate = (at: number) => {
  if (!at) {
    return "未记录";
  }

  const date = new Date(at);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")} ${String(date.getHours()).padStart(2, "0")}:${String(
    date.getMinutes(),
  ).padStart(2, "0")}`;
};

export const BackupInspectionCard = (props: BackupInspectionCardProps) => (
  <div class="rounded-[4px] border border-border bg-muted/30 px-3 py-2.5">
    <div class="flex flex-wrap items-center gap-2">
      <span class="text-sm font-medium text-foreground">校验通过</span>
      <span class="rounded-[3px] bg-card px-1.5 py-0.5 text-[10px] tabular-nums text-muted-foreground shadow-soft">
        v{props.inspection.formatVersion}
      </span>
      <Show when={props.inspection.migrated}>
        <span class="rounded-[3px] bg-card px-1.5 py-0.5 text-[10px] text-muted-foreground shadow-soft">
          已从旧版迁移
        </span>
      </Show>
      <span class="ml-auto text-[11px] tabular-nums text-muted-foreground">
        {formatDate(props.inspection.createdAt)}
      </span>
    </div>
    <dl class="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11px] text-muted-foreground">
      <div class="flex items-center justify-between gap-3">
        <dt>提供商 / 模型</dt>
        <dd class="tabular-nums text-foreground/85">
          {props.inspection.providerCount} / {props.inspection.modelCount}
        </dd>
      </div>
      <div class="flex items-center justify-between gap-3">
        <dt>会话 / 归档</dt>
        <dd class="tabular-nums text-foreground/85">
          {props.inspection.sessionCount} / {props.inspection.archivedCount}
        </dd>
      </div>
      <div class="flex items-center justify-between gap-3">
        <dt>消息总数</dt>
        <dd class="tabular-nums text-foreground/85">{props.inspection.messageCount}</dd>
      </div>
      <div class="flex items-center justify-between gap-3">
        <dt>扩展 / 快捷键</dt>
        <dd class="tabular-nums text-foreground/85">
          {props.inspection.extensionCount} / {props.inspection.shortcutCount}
        </dd>
      </div>
      <div class="flex items-center justify-between gap-3">
        <dt>包含 API Key</dt>
        <dd
          class={cn(
            "tabular-nums",
            props.inspection.hasApiKeys
              ? "text-amber-600 dark:text-amber-400"
              : "text-foreground/85",
          )}
        >
          {props.inspection.hasApiKeys ? "是，请妥善保管" : "否"}
        </dd>
      </div>
      <div class="flex items-center justify-between gap-3">
        <dt>扩展构成</dt>
        <dd class="truncate tabular-nums text-foreground/85">
          {Object.entries(props.inspection.extensionCounts)
            .map(([kind, count]) => `${kind} ${count}`)
            .join(" · ") || "无"}
        </dd>
      </div>
    </dl>
  </div>
);
