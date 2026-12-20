import { createEffect, createSignal, Show } from "solid-js";
import { getErrorMessage } from "@/shared/lib/backend";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Modal } from "@/shared/ui/modal";
import { SelectField } from "@/shared/ui/select";
import { settingsStyles } from "@/modules/settings/styles/settingsStyles";
import {
  getToolSecurityConfig,
  normalizeSecurityConfig,
  resolveWorkspaceKey,
  saveWorkspacePolicy,
} from "../services/securityService";
import type {
  FileToolMode,
  ShellToolMode,
  ToolPolicy,
  ToolSecurityConfig,
  WorkspaceOverride,
} from "../types/security.types";

const FILE_OPTIONS = [
  { value: "write", label: "读写" },
  { value: "read", label: "只读" },
  { value: "deny", label: "禁用" },
];

const SHELL_OPTIONS = [
  { value: "ask", label: "每次确认" },
  { value: "allow", label: "直接允许" },
  { value: "deny", label: "禁用" },
];

type WorkspaceSecurityDialogProps = {
  open: boolean;
  workspace: string;
  onClose: () => void;
};

const fromGlobal = (policy: ToolPolicy): WorkspaceOverride => ({
  fileMode: policy.fileMode,
  shellMode: policy.shellMode,
  confirmDanger: policy.confirmDanger,
});

export const WorkspaceSecurityDialog = (props: WorkspaceSecurityDialogProps) => {
  const [loading, setLoading] = createSignal(true);
  const [saving, setSaving] = createSignal(false);
  const [inherit, setInherit] = createSignal(true);
  const [global, setGlobal] = createSignal<ToolPolicy | null>(null);
  const [policy, setPolicy] = createSignal<WorkspaceOverride>({
    fileMode: "write",
    shellMode: "ask",
    confirmDanger: true,
  });
  const [error, setError] = createSignal<string | null>(null);
  let loadSeq = 0;

  const key = () => resolveWorkspaceKey(props.workspace);

  createEffect(() => {
    if (!props.open) {
      return;
    }

    const seq = ++loadSeq;
    const workspaceKey = key();
    setLoading(true);
    setError(null);

    void getToolSecurityConfig()
      .then((raw) => {
        if (seq !== loadSeq) {
          return;
        }

        const config: ToolSecurityConfig = normalizeSecurityConfig(raw);
        const override = config.workspaces[workspaceKey] ?? null;
        setGlobal(config.global);
        setInherit(!override);
        setPolicy(override ? { ...override } : fromGlobal(config.global));
      })
      .catch((cause) => {
        if (seq === loadSeq) {
          setError(getErrorMessage(cause));
        }
      })
      .finally(() => {
        if (seq === loadSeq) {
          setLoading(false);
        }
      });
  });

  const close = () => {
    if (!saving()) {
      props.onClose();
    }
  };

  const submit = async () => {
    if (loading() || saving()) {
      return;
    }

    setSaving(true);
    setError(null);

    try {
      await saveWorkspacePolicy(key(), inherit() ? null : policy());
      props.onClose();
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={props.open}
      onOpenChange={(open) => {
        if (!open) {
          close();
        }
      }}
      title="工作区权限"
      class="max-w-[520px]"
      footerRight={
        <>
          <Button
            variant="outline"
            disabled={saving()}
            onClick={close}
            class={settingsStyles.button}
          >
            取消
          </Button>
          <Button
            disabled={loading() || saving()}
            onClick={() => void submit()}
            class={settingsStyles.button}
          >
            {saving() ? "保存中..." : "保存"}
          </Button>
        </>
      }
    >
      <div class="flex flex-col gap-4">
        <div class={settingsStyles.field}>
          <span class={settingsStyles.label}>工作区目录</span>
          <div class="break-all rounded-[4px] border border-border bg-muted/40 px-3 py-2 font-mono text-[12px] leading-4 text-muted-foreground">
            {props.workspace || "浏览器本地会话"}
          </div>
        </div>

        <Show
          when={!loading()}
          fallback={
            <div class={cn(settingsStyles.card, settingsStyles.emptyState)}>加载中...</div>
          }
        >
          <div class={cn(settingsStyles.card, settingsStyles.cardRow)}>
            <div class="flex min-w-0 flex-col gap-1">
              <span class={settingsStyles.label}>继承全局策略</span>
              <span class={settingsStyles.description}>
                {inherit()
                  ? `当前跟随全局：${global()?.fileMode === "read" ? "只读" : global()?.fileMode === "deny" ? "禁用" : "读写"}文件 · ${global()?.shellMode === "allow" ? "直接允许" : global()?.shellMode === "deny" ? "禁用" : "每次确认"}命令`
                  : "仅对当前工作区覆盖文件与命令权限"}
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={inherit()}
              aria-label="继承全局策略"
              disabled={saving()}
              class={cn(
                "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-50",
                inherit() ? "border-primary bg-primary" : "border-border bg-muted",
              )}
              onClick={() => setInherit((value) => !value)}
            >
              <span
                class={cn(
                  "inline-block h-3.5 w-3.5 rounded-full bg-card shadow-sm transition-transform",
                  inherit() ? "translate-x-[18px]" : "translate-x-[2px]",
                )}
              />
            </button>
          </div>

          <Show when={!inherit()}>
            <div class={settingsStyles.card}>
              <div class={cn(settingsStyles.cardRow, "border-b border-border")}>
                <div class="flex min-w-0 flex-col gap-1">
                  <span class={settingsStyles.label}>文件工具权限</span>
                  <span class={settingsStyles.description}>读写、只读或完全禁用</span>
                </div>
                <SelectField
                  ariaLabel="工作区文件工具权限"
                  class="w-40 shrink-0"
                  value={policy().fileMode}
                  options={FILE_OPTIONS}
                  disabled={saving()}
                  onChange={(value) =>
                    setPolicy((current) => ({
                      ...current,
                      fileMode: value as FileToolMode,
                    }))
                  }
                />
              </div>

              <div class={cn(settingsStyles.cardRow, "border-b border-border")}>
                <div class="flex min-w-0 flex-col gap-1">
                  <span class={settingsStyles.label}>命令执行权限</span>
                  <span class={settingsStyles.description}>PowerShell 确认策略</span>
                </div>
                <SelectField
                  ariaLabel="工作区命令执行权限"
                  class="w-40 shrink-0"
                  value={policy().shellMode}
                  options={SHELL_OPTIONS}
                  disabled={saving()}
                  onChange={(value) =>
                    setPolicy((current) => ({
                      ...current,
                      shellMode: value as ShellToolMode,
                    }))
                  }
                />
              </div>

              <div class={settingsStyles.cardRow}>
                <div class="flex min-w-0 flex-col gap-1">
                  <span class={settingsStyles.label}>危险操作确认</span>
                  <span class={settingsStyles.description}>删除或高风险命令前确认</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={policy().confirmDanger}
                  aria-label="工作区危险操作确认"
                  disabled={saving()}
                  class={cn(
                    "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-50",
                    policy().confirmDanger ? "border-primary bg-primary" : "border-border bg-muted",
                  )}
                  onClick={() =>
                    setPolicy((current) => ({
                      ...current,
                      confirmDanger: !current.confirmDanger,
                    }))
                  }
                >
                  <span
                    class={cn(
                      "inline-block h-3.5 w-3.5 rounded-full bg-card shadow-sm transition-transform",
                      policy().confirmDanger ? "translate-x-[18px]" : "translate-x-[2px]",
                    )}
                  />
                </button>
              </div>
            </div>
          </Show>
        </Show>

        <Show when={error()}>
          <p class="text-[13px] leading-5 text-destructive">{error()}</p>
        </Show>
      </div>
    </Modal>
  );
};
