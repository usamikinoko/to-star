use crate::agent::models::ToolCall;
use crate::agent::tools::label_of;
use crate::storage::models::{ToolPolicy, ToolSecurityConfig, WorkspaceOverride};
use futures_util::future::{Either, select};
use serde::Serialize;
use serde_json::Value;
use std::collections::HashMap;
use std::pin::pin;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter};
use tokio::sync::{oneshot, watch};
use uuid::Uuid;

const RISKY_PATTERNS: [&str; 12] = [
    "remove-item",
    "format-",
    "shutdown",
    "restart-computer",
    "stop-computer",
    "stop-process",
    "taskkill",
    "reg delete",
    "reg add",
    "set-executionpolicy",
    "invoke-expression",
    "clear-disk",
];

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ApprovalRequest {
    pub request_id: String,
    pub session_id: String,
    pub tool_name: String,
    pub tool_label: String,
    pub reason: String,
    pub detail: String,
}

pub enum Decision {
    Allow,
    Confirm(String),
    Deny(String),
}

pub enum Authorization {
    Allowed,
    Stopped,
    Denied(String),
}

#[derive(Default)]
pub struct ApprovalState {
    pending: Mutex<HashMap<String, oneshot::Sender<bool>>>,
}

impl ApprovalState {
    fn create(&self) -> Result<(String, oneshot::Receiver<bool>), String> {
        let mut pending = self
            .pending
            .lock()
            .map_err(|_| "审批状态锁异常".to_string())?;
        let request_id = Uuid::new_v4().to_string();
        let (sender, receiver) = oneshot::channel();
        pending.insert(request_id.clone(), sender);
        Ok((request_id, receiver))
    }

    fn cancel(&self, request_id: &str) {
        if let Ok(mut pending) = self.pending.lock() {
            pending.remove(request_id);
        }
    }

    pub fn resolve(&self, request_id: &str, approved: bool) -> Result<(), String> {
        let sender = self
            .pending
            .lock()
            .map_err(|_| "审批状态锁异常".to_string())?
            .remove(request_id)
            .ok_or_else(|| "审批请求已失效".to_string())?;
        sender
            .send(approved)
            .map_err(|_| "审批请求已失效".to_string())
    }
}

pub fn effective_policy(config: &ToolSecurityConfig, workspace: &str) -> ToolPolicy {
    let mut policy = config.global.clone();

    if let Some(overrides) = config.workspaces.get(workspace) {
        apply_override(&mut policy, overrides);
    }

    policy
}

pub fn apply_override(policy: &mut ToolPolicy, overrides: &WorkspaceOverride) {
    policy.file_mode = overrides.file_mode.clone();
    policy.shell_mode = overrides.shell_mode.clone();
    policy.confirm_danger = overrides.confirm_danger;
}

fn file_read_tool(name: &str) -> bool {
    matches!(name, "list_files" | "read_file")
}

fn file_write_tool(name: &str) -> bool {
    matches!(
        name,
        "write_file" | "edit_file" | "mkdir" | "move_path" | "copy_path" | "delete_path"
    )
}

fn risky_command(command: &str) -> bool {
    RISKY_PATTERNS
        .iter()
        .any(|pattern| command.contains(pattern))
}

fn shell_decision(policy: &ToolPolicy, args: &Value) -> Decision {
    if policy.shell_mode == "deny" {
        return Decision::Deny("命令执行已在当前工作区禁用".to_string());
    }

    let command = args
        .get("command")
        .and_then(Value::as_str)
        .unwrap_or("")
        .trim();

    if command.is_empty() {
        return Decision::Deny("缺少参数：command".to_string());
    }

    let lower = command.to_lowercase();

    for pattern in &policy.command_denylist {
        let needle = pattern.trim().to_lowercase();

        if !needle.is_empty() && lower.contains(&needle) {
            return Decision::Deny(format!("命令命中黑名单规则：{needle}"));
        }
    }

    let allowlist: Vec<String> = policy
        .command_allowlist
        .iter()
        .map(|item| item.trim().to_lowercase())
        .filter(|item| !item.is_empty())
        .collect();

    if !allowlist.is_empty() && !allowlist.iter().any(|prefix| lower.starts_with(prefix)) {
        return Decision::Deny("命令不在当前工作区的白名单范围内".to_string());
    }

    if policy.shell_mode == "ask" {
        return Decision::Confirm("执行 PowerShell 命令".to_string());
    }

    if policy.confirm_danger && risky_command(&lower) {
        return Decision::Confirm("执行可能修改系统配置或删除数据的 PowerShell 命令".to_string());
    }

    Decision::Allow
}

pub fn decide(policy: &ToolPolicy, call: &ToolCall, args: &Value) -> Decision {
    if call.name == "run_pwsh" {
        return shell_decision(policy, args);
    }

    if file_read_tool(&call.name) {
        return if policy.file_mode == "deny" {
            Decision::Deny("文件工具已在当前工作区禁用".to_string())
        } else {
            Decision::Allow
        };
    }

    if file_write_tool(&call.name) {
        if policy.file_mode == "deny" {
            return Decision::Deny("文件工具已在当前工作区禁用".to_string());
        }

        if policy.file_mode == "read" {
            return Decision::Deny("当前工作区文件工具为只读模式，禁止写入或修改".to_string());
        }

        if call.name == "delete_path" && policy.confirm_danger {
            return Decision::Confirm("删除工作区内的文件或目录不可恢复".to_string());
        }
    }

    Decision::Allow
}

fn clip_detail(text: &str) -> String {
    if text.chars().count() <= 400 {
        return text.to_string();
    }

    let mut value: String = text.chars().take(400).collect();
    value.push('…');
    value
}

pub fn detail_of(call: &ToolCall, args: &Value) -> String {
    let mut parts = Vec::new();

    for key in ["command", "path", "from", "to"] {
        if let Some(value) = args.get(key).and_then(Value::as_str) {
            let trimmed = value.trim();

            if !trimmed.is_empty() {
                parts.push(format!("{key}: {trimmed}"));
            }
        }
    }

    if parts.is_empty() {
        parts.push(
            serde_json::to_string(args)
                .unwrap_or_else(|_| call.arguments.clone())
                .to_string(),
        );
    }

    clip_detail(&parts.join("\n"))
}

async fn wait_approval(
    receiver: oneshot::Receiver<bool>,
    stop: &mut watch::Receiver<bool>,
) -> Option<bool> {
    let recv_fut = pin!(receiver);
    let stop_fut = pin!(stop.changed());

    match select(recv_fut, stop_fut).await {
        Either::Left((result, _)) => Some(result.unwrap_or(false)),
        Either::Right((_, _)) => None,
    }
}

pub async fn authorize(
    app: &AppHandle,
    session_id: &str,
    policy: &ToolPolicy,
    call: &ToolCall,
    args: &Value,
    approvals: &ApprovalState,
    stop: &mut watch::Receiver<bool>,
) -> Authorization {
    match decide(policy, call, args) {
        Decision::Allow => Authorization::Allowed,
        Decision::Deny(reason) => Authorization::Denied(reason),
        Decision::Confirm(reason) => {
            let Ok((request_id, receiver)) = approvals.create() else {
                return Authorization::Denied("无法创建审批请求".to_string());
            };
            let payload = ApprovalRequest {
                request_id: request_id.clone(),
                session_id: session_id.to_string(),
                tool_name: call.name.clone(),
                tool_label: label_of(&call.name),
                reason,
                detail: detail_of(call, args),
            };

            if let Err(error) = app.emit("agent-approval", &payload) {
                approvals.cancel(&request_id);
                return Authorization::Denied(format!("无法发送审批请求：{error}"));
            }

            match wait_approval(receiver, stop).await {
                None => {
                    approvals.cancel(&request_id);
                    Authorization::Stopped
                }
                Some(true) => Authorization::Allowed,
                Some(false) => Authorization::Denied("用户拒绝了该操作".to_string()),
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn call(name: &str) -> ToolCall {
        ToolCall {
            id: "call-1".to_string(),
            name: name.to_string(),
            arguments: "{}".to_string(),
        }
    }

    fn args(value: Value) -> Value {
        value
    }

    #[test]
    fn enforces_file_modes_and_danger_confirmation() {
        let mut policy = ToolPolicy::default();
        assert!(matches!(
            decide(&policy, &call("read_file"), &args(json!({"path": "a.txt"}))),
            Decision::Allow
        ));
        assert!(matches!(
            decide(
                &policy,
                &call("delete_path"),
                &args(json!({"path": "a.txt"}))
            ),
            Decision::Confirm(_)
        ));
        policy.file_mode = "read".to_string();
        assert!(matches!(
            decide(
                &policy,
                &call("write_file"),
                &args(json!({"path": "a.txt"}))
            ),
            Decision::Deny(_)
        ));
        assert!(matches!(
            decide(&policy, &call("list_files"), &args(json!({}))),
            Decision::Allow
        ));
        policy.file_mode = "deny".to_string();
        assert!(matches!(
            decide(&policy, &call("read_file"), &args(json!({"path": "a.txt"}))),
            Decision::Deny(_)
        ));
    }

    #[test]
    fn enforces_shell_boundaries() {
        let mut policy = ToolPolicy::default();
        let command = |text: &str| args(json!({ "command": text }));
        assert!(matches!(
            decide(&policy, &call("run_pwsh"), &command("Get-Location")),
            Decision::Confirm(_)
        ));
        assert!(matches!(
            decide(&policy, &call("run_pwsh"), &command("shutdown /s")),
            Decision::Deny(_)
        ));
        policy.shell_mode = "allow".to_string();
        assert!(matches!(
            decide(&policy, &call("run_pwsh"), &command("Get-Location")),
            Decision::Allow
        ));
        assert!(matches!(
            decide(&policy, &call("run_pwsh"), &command("Remove-Item foo")),
            Decision::Confirm(_)
        ));
        policy.command_allowlist = vec!["get-".to_string()];
        assert!(matches!(
            decide(&policy, &call("run_pwsh"), &command("Get-Date")),
            Decision::Allow
        ));
        assert!(matches!(
            decide(&policy, &call("run_pwsh"), &command("Write-Output hi")),
            Decision::Deny(_)
        ));
        policy.shell_mode = "deny".to_string();
        assert!(matches!(
            decide(&policy, &call("run_pwsh"), &command("Get-Date")),
            Decision::Deny(_)
        ));
    }

    #[test]
    fn applies_workspace_override() {
        let mut config = ToolSecurityConfig::default();
        assert_eq!(config.global.file_mode, "write");
        assert_eq!(config.global.shell_mode, "ask");
        config.workspaces.insert(
            "D:/work".to_string(),
            WorkspaceOverride {
                file_mode: "read".to_string(),
                shell_mode: "deny".to_string(),
                confirm_danger: false,
            },
        );
        let policy = effective_policy(&config, "D:/work");
        assert_eq!(policy.file_mode, "read");
        assert_eq!(policy.shell_mode, "deny");
        assert!(!policy.confirm_danger);
        assert_eq!(policy.command_denylist.len(), 5);
        let other = effective_policy(&config, "D:/other");
        assert_eq!(other.file_mode, "write");
    }
}
