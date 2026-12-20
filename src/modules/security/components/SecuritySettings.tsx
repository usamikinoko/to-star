import { createSignal, For, onMount, Show } from "solid-js";
import { logError } from "@/modules/logging/services/logger";
import { notifyError, notifyInfo } from "@/modules/message/state/messageStore";
import { getErrorMessage } from "@/shared/lib/backend";
import { cn } from "@/shared/lib/utils";
import { SelectField } from "@/shared/ui/select";
import { settingsStyles } from "@/modules/settings/styles/settingsStyles";
import {
  DEFAULT_SECURITY_CONFIG,
  getToolSecurityConfig,
  normalizeSecurityConfig,
  saveToolSecurityConfig,
} from "../services/securityService";
import type {
  FileToolMode,
  ShellToolMode,
  ToolPolicy,
  ToolSecurityConfig,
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

const fileLabel = (mode: FileToolMode) =>
  mode === "deny" ? "禁用文件工具" : mode === "read" ? "只读" : "读写";

const shellLabel = (mode: ShellToolMode) =>
  mode === "deny" ? "禁用" : mode === "allow" ? "直接允许" : "每次确认";

export const SecuritySettings = () => {
  const [config, setConfig] = createSignal<ToolSecurityConfig>({
    global: { ...DEFAULT_SECURITY_CONFIG.global },
    workspaces: {},
  });
  const [allowDraft, setAllowDraft] = createSignal("");
  const [denyDraft, setDenyDraft] = createSignal("");
  const [loading, setLoading] = createSignal(true);
  const [saving, setSaving] = createSignal(false);
  let saveSeq = 0;

  const syncDrafts = (policy: ToolPolicy) => {
    setAllowDraft(policy.commandAllowlist.join("\n"));
    setDenyDraft(policy.commandDenylist.join("\n"));
  };

  onMount(async () => {
    try {
      const stored = normalizeSecurityConfig(await getToolSecurityConfig());
      setConfig(stored);
      syncDrafts(stored.global);
    } catch (error) {
      const message = getErrorMessage(error);
      logError("security", `读取安全配置失败：${message}`);
      notifyError(message);
    } finally {
      setLoading(false);
    }
  });

  const parseLines = (value: string) =>
    value
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);

  const currentGlobal = (overrides?: Partial<ToolPolicy>): ToolPolicy => ({
    ...config().global,
    commandAllowlist: parseLines(allowDraft()),
    commandDenylist: parseLines(denyDraft()),
    ...overrides,
  });

  const persist = async (next: ToolSecurityConfig) => {
    const normalized = normalizeSecurityConfig(next);
    setConfig(normalized);
    syncDrafts(normalized.global);
    const seq = ++saveSeq;
    setSaving(true);

    try {
      const saved = normalizeSecurityConfig(await saveToolSecurityConfig(normalized));

      if (seq === saveSeq) {
        setConfig(saved);
        syncDrafts(saved.global);
      }
    } catch (error) {
      const message = getErrorMessage(error);
      logError("security", `保存安全配置失败：${message}`);
      notifyError(message);
    } finally {
      if (seq === saveSeq) {
        setSaving(false);
      }
    }
  };

  const persistGlobal = (policy: ToolPolicy) => {
    void persist({ ...config(), global: policy });
  };

  const commitDrafts = () => {
    persistGlobal(currentGlobal());
  };

  const removeOverride = async (workspace: string) => {
    const workspaces = { ...config().workspaces };
    delete workspaces[workspace];
    await persist({ ...config(), workspaces });
    notifyInfo("已恢复继承全局策略");
  };

  const overrides = () => Object.entries(config().workspaces);

  return (
    <div class={settingsStyles.page}>
      <header class={settingsStyles.header}>
        <h2 class={settingsStyles.pageTitle}>安全与权限</h2>
        <p class={settingsStyles.pageSubtitle}>控制工作区文件工具、命令执行边界与危险操作确认</p>
      </header>

      <Show
        when={!loading()}
        fallback={<div class={cn(settingsStyles.card, settingsStyles.emptyState)}>加载中...</div>}
      >
        <section class={settingsStyles.section}>
          <h3 class={settingsStyles.sectionTitle}>全局默认策略</h3>
          <div class={settingsStyles.card}>
            <div class={cn(settingsStyles.cardRow, "border-b border-border")}>
              <div class="flex min-w-0 flex-col gap-1">
                <span class={settingsStyles.label}>文件工具权限</span>
                <span class={settingsStyles.description}>
                  所有文件工具都被限制在当前工作区目录内
                </span>
              </div>
              <SelectField
                ariaLabel="文件工具权限"
                class="w-44 shrink-0"
                value={config().global.fileMode}
                options={FILE_OPTIONS}
                disabled={saving()}
                onChange={(value) =>
                  persistGlobal(currentGlobal({ fileMode: value as FileToolMode }))
                }
              />
            </div>

            <div class={cn(settingsStyles.cardRow, "border-b border-border")}>
              <div class="flex min-w-0 flex-col gap-1">
                <span class={settingsStyles.label}>命令执行权限</span>
                <span class={settingsStyles.description}>
                  控制 PowerShell 工具是否需要逐次确认
                </span>
              </div>
              <SelectField
                ariaLabel="命令执行权限"
                class="w-44 shrink-0"
                value={config().global.shellMode}
                options={SHELL_OPTIONS}
                disabled={saving()}
                onChange={(value) =>
                  persistGlobal(currentGlobal({ shellMode: value as ShellToolMode }))
                }
              />
            </div>

            <div class={cn(settingsStyles.cardRow, "border-b border-border")}>
              <div class="flex min-w-0 flex-col gap-1">
                <span class={settingsStyles.label}>危险操作确认</span>
                <span class={settingsStyles.description}>
                  删除工作区内容或执行高风险命令前弹出确认
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={config().global.confirmDanger}
                aria-label="危险操作确认"
                disabled={saving()}
                class={cn(
                  "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-50",
                  config().global.confirmDanger
                    ? "border-primary bg-primary"
                    : "border-border bg-muted",
                )}
                onClick={() =>
                  persistGlobal(currentGlobal({ confirmDanger: !config().global.confirmDanger }))
                }
              >
                <span
                  class={cn(
                    "inline-block h-3.5 w-3.5 rounded-full bg-card shadow-sm transition-transform",
                    config().global.confirmDanger ? "translate-x-[18px]" : "translate-x-[2px]",
                  )}
                />
              </button>
            </div>

            <div class="flex flex-col gap-4 px-4 py-4">
              <label class={settingsStyles.field}>
                <span class={settingsStyles.label}>命令白名单</span>
                <textarea
                  value={allowDraft()}
                  disabled={saving()}
                  spellcheck={false}
                  placeholder={"每行一个命令前缀，留空表示不限制\n例如：git、Get-ChildItem"}
                  onInput={(event) => setAllowDraft(event.currentTarget.value)}
                  onBlur={commitDrafts}
                  class={settingsStyles.textarea}
                />
                <span class={settingsStyles.description}>
                  非空时仅允许以这些前缀开头的命令
                </span>
              </label>
              <label class={settingsStyles.field}>
                <span class={settingsStyles.label}>命令黑名单</span>
                <textarea
                  value={denyDraft()}
                  disabled={saving()}
                  spellcheck={false}
                  placeholder="每行一个关键词或片段，命中即拒绝"
                  onInput={(event) => setDenyDraft(event.currentTarget.value)}
                  onBlur={commitDrafts}
                  class={settingsStyles.textarea}
                />
              </label>
            </div>
          </div>
        </section>

        <section class={settingsStyles.section}>
          <h3 class={settingsStyles.sectionTitle}>工作区覆盖</h3>
          <div class={settingsStyles.card}>
            <Show
              when={overrides().length > 0}
              fallback={
                <div class={settingsStyles.emptyState}>
                  暂无工作区覆盖，可在工作区顶部“权限”中单独配置
                </div>
              }
            >
              <For each={overrides()}>
                {(entry, index) => (
                  <div
                    class={cn(
                      "flex items-center justify-between gap-4 px-4 py-3",
                      index() > 0 && "border-t border-border",
                    )}
                  >
                    <div class="flex min-w-0 flex-col gap-1">
                      <span class="truncate font-mono text-[12px] leading-4 text-foreground">
                        {entry[0]}
                      </span>
                      <span class={settingsStyles.description}>
                        {fileLabel(entry[1].fileMode)} · {shellLabel(entry[1].shellMode)}
                        {entry[1].confirmDanger ? " · 危险确认" : ""}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={saving()}
                      class="inline-flex h-8 shrink-0 items-center rounded-[4px] px-3 text-[13px] text-muted-foreground outline-none transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-50"
                      onClick={() => void removeOverride(entry[0])}
                    >
                      移除
                    </button>
                  </div>
                )}
              </For>
            </Show>
          </div>
        </section>
      </Show>
    </div>
  );
};
