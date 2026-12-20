import { createSignal, For, onMount, Show } from "solid-js";
import { logError } from "@/modules/logging/services/logger";
import { notifyError, notifyInfo } from "@/modules/message/state/messageStore";
import { getErrorMessage } from "@/shared/lib/backend";
import { cn } from "@/shared/lib/utils";
import { ChevronDownIcon } from "@/shared/ui/icons/AppIcons";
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

const selectClass =
  "h-9 w-full appearance-none rounded-[4px] border border-border bg-card px-3 pr-8 text-sm text-foreground outline-none transition-colors focus:border-ring focus:ring-2 focus:ring-ring/15 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground";

const textareaClass =
  "min-h-[68px] w-full resize-y rounded-[4px] border border-border bg-card px-3 py-2 text-sm leading-5 text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-ring focus:ring-2 focus:ring-ring/15 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground";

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
    <div class="flex w-full flex-col gap-5">
      <header class="flex flex-col">
        <h2 class="text-[18px] font-bold leading-7 text-foreground">安全与权限</h2>
        <p class="mt-0.5 text-sm text-muted-foreground">
          控制工作区文件工具、命令执行边界与危险操作确认
        </p>
      </header>

      <Show
        when={!loading()}
        fallback={
          <div class="flex h-16 items-center justify-center rounded-[4px] border border-border bg-card text-sm text-muted-foreground shadow-soft">
            加载中...
          </div>
        }
      >
        <section class="flex flex-col">
          <h3 class="mb-2 text-sm font-semibold leading-5 text-foreground">全局默认策略</h3>
          <div class="overflow-hidden rounded-[4px] border border-border bg-card shadow-soft">
            <div class="flex items-center justify-between gap-4 border-b border-border px-3.5 py-3">
              <div class="flex min-w-0 flex-col gap-0.5">
                <span class="text-sm font-medium text-foreground">文件工具权限</span>
                <span class="text-sm text-muted-foreground">
                  所有文件工具都被限制在当前工作区目录内
                </span>
              </div>
              <div class="relative w-44 shrink-0">
                <select
                  aria-label="文件工具权限"
                  value={config().global.fileMode}
                  disabled={saving()}
                  onChange={(event) =>
                    persistGlobal(
                      currentGlobal({ fileMode: event.currentTarget.value as FileToolMode }),
                    )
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
                <span class="text-sm text-muted-foreground">
                  控制 PowerShell 工具是否需要逐次确认
                </span>
              </div>
              <div class="relative w-44 shrink-0">
                <select
                  aria-label="命令执行权限"
                  value={config().global.shellMode}
                  disabled={saving()}
                  onChange={(event) =>
                    persistGlobal(
                      currentGlobal({ shellMode: event.currentTarget.value as ShellToolMode }),
                    )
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

            <div class="flex items-center justify-between gap-4 border-b border-border px-3.5 py-3">
              <div class="flex min-w-0 flex-col gap-0.5">
                <span class="text-sm font-medium text-foreground">危险操作确认</span>
                <span class="text-sm text-muted-foreground">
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

            <div class="flex flex-col gap-3 px-3.5 py-3">
              <label class="flex flex-col gap-1.5">
                <span class="text-sm font-medium text-foreground">命令白名单</span>
                <textarea
                  value={allowDraft()}
                  disabled={saving()}
                  spellcheck={false}
                  placeholder={"每行一个命令前缀，留空表示不限制\n例如：git、Get-ChildItem"}
                  onInput={(event) => setAllowDraft(event.currentTarget.value)}
                  onBlur={commitDrafts}
                  class={textareaClass}
                />
                <span class="text-sm text-muted-foreground">
                  非空时仅允许以这些前缀开头的命令
                </span>
              </label>
              <label class="flex flex-col gap-1.5">
                <span class="text-sm font-medium text-foreground">命令黑名单</span>
                <textarea
                  value={denyDraft()}
                  disabled={saving()}
                  spellcheck={false}
                  placeholder="每行一个关键词或片段，命中即拒绝"
                  onInput={(event) => setDenyDraft(event.currentTarget.value)}
                  onBlur={commitDrafts}
                  class={textareaClass}
                />
              </label>
            </div>
          </div>
        </section>

        <section class="flex flex-col">
          <h3 class="mb-2 text-sm font-semibold leading-5 text-foreground">工作区覆盖</h3>
          <div class="overflow-hidden rounded-[4px] border border-border bg-card shadow-soft">
            <Show
              when={overrides().length > 0}
              fallback={
                <div class="flex h-16 items-center justify-center px-3 text-center text-sm text-muted-foreground">
                  暂无工作区覆盖，可在工作区顶部“权限”中单独配置
                </div>
              }
            >
              <For each={overrides()}>
                {(entry, index) => (
                  <div
                    class={cn(
                      "flex items-center justify-between gap-3 px-3.5 py-2.5",
                      index() > 0 && "border-t border-border",
                    )}
                  >
                    <div class="flex min-w-0 flex-col gap-0.5">
                      <span class="truncate font-mono text-[11px] text-foreground">
                        {entry[0]}
                      </span>
                      <span class="text-[11px] text-muted-foreground">
                        {fileLabel(entry[1].fileMode)} · {shellLabel(entry[1].shellMode)}
                        {entry[1].confirmDanger ? " · 危险确认" : ""}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={saving()}
                      class="inline-flex h-7 shrink-0 items-center rounded-[4px] px-2 text-[11px] text-muted-foreground outline-none transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-50"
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
