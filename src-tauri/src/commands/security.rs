use crate::agent::security::ApprovalState;
use crate::storage::models::{ToolPolicy, ToolSecurityConfig, WorkspaceOverride};
use crate::storage::repository::{StoreState, with_store_read, with_store_write};
use tauri::{AppHandle, State};

fn clean_lines(value: Vec<String>) -> Vec<String> {
    let mut items = Vec::new();

    for raw in value {
        let trimmed = raw.trim();

        if trimmed.is_empty() {
            continue;
        }

        let clipped: String = trimmed.chars().take(120).collect();

        if !items
            .iter()
            .any(|item: &String| item.eq_ignore_ascii_case(&clipped))
        {
            items.push(clipped);
        }

        if items.len() >= 50 {
            break;
        }
    }

    items
}

pub fn normalize_policy(mut policy: ToolPolicy) -> Result<ToolPolicy, String> {
    policy.file_mode = policy.file_mode.trim().to_lowercase();
    policy.shell_mode = policy.shell_mode.trim().to_lowercase();

    if !matches!(policy.file_mode.as_str(), "write" | "read" | "deny") {
        return Err("文件工具权限无效".to_string());
    }

    if !matches!(policy.shell_mode.as_str(), "ask" | "allow" | "deny") {
        return Err("命令执行权限无效".to_string());
    }

    policy.command_allowlist = clean_lines(policy.command_allowlist);
    policy.command_denylist = clean_lines(policy.command_denylist);
    Ok(policy)
}

fn normalize_override(mut policy: WorkspaceOverride) -> Result<WorkspaceOverride, String> {
    let normalized = normalize_policy(ToolPolicy {
        file_mode: policy.file_mode,
        shell_mode: policy.shell_mode,
        confirm_danger: policy.confirm_danger,
        command_allowlist: Vec::new(),
        command_denylist: Vec::new(),
    })?;
    policy.file_mode = normalized.file_mode;
    policy.shell_mode = normalized.shell_mode;
    policy.confirm_danger = normalized.confirm_danger;
    Ok(policy)
}

pub fn normalize_security(mut config: ToolSecurityConfig) -> Result<ToolSecurityConfig, String> {
    config.global = normalize_policy(config.global)?;
    let mut workspaces = std::collections::HashMap::new();

    for (workspace, policy) in config.workspaces {
        let key = workspace.trim().to_string();

        if key.is_empty() {
            continue;
        }

        workspaces.insert(key, normalize_override(policy)?);
    }

    config.workspaces = workspaces;
    Ok(config)
}

#[tauri::command]
pub fn get_tool_security_config(
    app: AppHandle,
    state: State<'_, StoreState>,
) -> Result<ToolSecurityConfig, String> {
    with_store_read(state.inner(), &app, |data| {
        normalize_security(data.security.clone())
    })
}

#[tauri::command]
pub fn save_tool_security_config(
    app: AppHandle,
    state: State<'_, StoreState>,
    config: ToolSecurityConfig,
) -> Result<ToolSecurityConfig, String> {
    let normalized = normalize_security(config)?;

    with_store_write(state.inner(), &app, |data| {
        data.security = normalized.clone();
        Ok(normalized)
    })
}

#[tauri::command]
pub fn save_workspace_policy(
    app: AppHandle,
    state: State<'_, StoreState>,
    workspace: String,
    policy: Option<WorkspaceOverride>,
) -> Result<(), String> {
    let key = workspace.trim().to_string();

    if key.is_empty() {
        return Err("工作区路径不能为空".to_string());
    }

    let normalized = match policy {
        Some(value) => Some(normalize_override(value)?),
        None => None,
    };

    with_store_write(state.inner(), &app, |data| {
        match normalized {
            Some(value) => {
                data.security.workspaces.insert(key, value);
            }
            None => {
                data.security.workspaces.remove(&key);
            }
        }
        Ok(())
    })
}

#[tauri::command]
pub fn resolve_approval(
    approval: State<'_, ApprovalState>,
    request_id: String,
    approved: bool,
) -> Result<(), String> {
    approval.resolve(&request_id, approved)
}
