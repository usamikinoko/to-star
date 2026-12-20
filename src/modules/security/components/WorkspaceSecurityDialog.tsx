import { createEffect, createSignal, Show } from "solid-js";
import { getErrorMessage } from "@/shared/lib/backend";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Modal } from "@/shared/ui/modal";
import { ChevronDownIcon } from "@/shared/ui/icons/AppIcons";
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

const selectClass =
  "h-9 w-full appearance-none rounded-[4px] border border-border bg-card px-3 pr-8 text-sm text-foreground outline-none transition-colors focus:border-ring focus:ring-2 focus:ring-ring/15 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground";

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
            class="h-8 px-3.5 text-sm"
          >
            取消
          </Button>
          <Button
            disabled={loading() || saving()}
            onClick={() => void submit()}
            class="h-8 px-3.5 text-sm"
          >
            {saving() ? "保存中..." : "保存"}
          </Button>
        </>
      }
    >
      <div class="flex flex-col gap-4">
        <div class="flex flex-col gap-1.5">
          <span class="text-sm font-medium text-foreground">工作区目录</span>
          <div class="rounded-[4px] border border-border bg-muted/40 px-3 py-2 font-mono text-[11px] leading-4 text-muted-foreground break-all">
            {props.workspace || "浏览器本地会话"}
          </div>
        </div>

        <Show
          when={!loading()}
          fallback={
            <div class="flex h-16 items-center justify-center rounded-[4px] border border-border bg-card text-sm text-muted-foreground">
              加载中...
            </div>
          }
        >
          <div class="flex items-center justify-between gap-4 rounded-[4px] border border-border bg-card px-3.5 py-3">
            <div class="flex min-w-0 flex-col gap-0.5">
              <span class="text-sm font-medium text-foreground">继承全局策略</span>
              <span class="text-sm text-muted-foreground">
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
            <div class="overflow-hidden rounded-[4px] border border-border bg-card">
              <div class="flex items-center justify-between gap-4 border-b border-border px-3.5 py-3">
                <div class="flex min-w-0 flex-col gap-0.5">
                  <span class="text-sm font-medium text-foreground">文件工具权限</span>
                  <span class="text-sm text-muted-foreground">读写、只读或完全禁用</span>
                </div>
                <div class="relative w-40 shrink-0">
                  <select
                    aria-label="工作区文件工具权限"
                    value={policy().fileMode}
                    disabled={saving()}
                    onChange={(event) =>
                      setPolicy((current) => ({
                        ...current,
                        fileMode: event.currentTarget.value as FileToolMode,
                      }))
                    }
                    class={selectClass}
                  >
                    <option value="write">读写</option>
                    <option value="read">只读</option>
                    <option value="deny">禁用</option>
                  </select>
                  <ChevronDownIcon class="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                </div>
              </div>

              <div class="flex items-center justify-between gap-4 border-b border-border px-3.5 py-3">
                <div class="flex min-w-0 flex-col gap-0.5">
                  <span class="text-sm font-medium text-foreground">命令执行权限</span>
                  <span class="text-sm text-muted-foreground">PowerShell 确认策略</span>
                </div>
                <div class="relative w-40 shrink-0">
                  <select
                    aria-label="工作区命令执行权限"
                    value={policy().shellMode}
                    disabled={saving()}
                    onChange={(event) =>
                      setPolicy((current) => ({
                        ...current,
                        shellMode: event.currentTarget.value as ShellToolMode,
                      }))
                    }
                    class={selectClass}
                  >
                    <option value="ask">每次确认</option>
                    <option value="allow">直接允许</option>
                    <option value="deny">禁用</option>
                  </select>
                  <ChevronDownIcon class="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                </div>
              </div>

              <div class="flex items-center justify-between gap-4 px-3.5 py-3">
                <div class="flex min-w-0 flex-col gap-0.5">
                  <span class="text-sm font-medium text-foreground">危险操作确认</span>
                  <span class="text-sm text-muted-foreground">删除或高风险命令前确认</span>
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
          <p class="text-sm leading-5 text-destructive">{error()}</p>
        </Show>
      </div>
    </Modal>
  );
};
