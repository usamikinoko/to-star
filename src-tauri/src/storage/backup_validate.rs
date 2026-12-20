use super::backup::{BACKUP_FORMAT, BACKUP_VERSION, BackupBundle};
use super::models::AppData;
use crate::agent::models::AgentSession;
use crate::extensions::ExtensionItem;
use std::collections::{HashMap, HashSet};

const EXTENSION_KINDS: [&str; 4] = ["skill", "tool", "prompt", "mcp"];

fn clean_id(id: &str) -> bool {
    let value = id.trim();
    !value.is_empty()
        && value.len() <= 64
        && value
            .chars()
            .all(|ch| ch.is_ascii_alphanumeric() || ch == '-')
}

fn valid_extension_id(id: &str) -> bool {
    let value = id.trim();
    !value.is_empty()
        && value.len() <= 64
        && value
            .chars()
            .all(|ch| ch.is_ascii_lowercase() || ch.is_ascii_digit() || ch == '-' || ch == '_')
}

fn validate_data(data: &AppData) -> Result<(), String> {
    if data.providers.len() > 100 {
        return Err("提供商数量超过备份上限".to_string());
    }

    let mut provider_ids = HashSet::new();

    for provider in &data.providers {
        let id = provider.id.trim();

        if id.is_empty() || provider.name.trim().is_empty() || provider.base_url.trim().is_empty() {
            return Err("提供商配置缺少必要字段".to_string());
        }

        if !provider_ids.insert(id.to_string()) {
            return Err(format!("提供商 ID 重复：{id}"));
        }

        if provider.models.len() > 500 {
            return Err("模型数量超过备份上限".to_string());
        }

        let mut model_ids = HashSet::new();

        for model in &provider.models {
            let model_id = model.id.trim();

            if model_id.is_empty() || model.display_name.trim().is_empty() {
                return Err(format!("模型配置缺少必要字段：{id}"));
            }

            if !model_ids.insert(model_id.to_string()) {
                return Err(format!("模型 ID 重复：{id}/{model_id}"));
            }
        }
    }

    if data.shortcuts.len() > 500 {
        return Err("快捷键配置数量超过上限".to_string());
    }

    let multi = &data.multi_agent;

    if multi.sub_agent_model != "follow" && multi.sub_agent_model != "custom" {
        return Err("子 Agent 模型模式无效".to_string());
    }

    if multi.sub_agent_model == "custom"
        && (multi
            .sub_agent_provider_id
            .as_deref()
            .map(|value| value.trim().is_empty())
            .unwrap_or(true)
            || multi
                .sub_agent_model_id
                .as_deref()
                .map(|value| value.trim().is_empty())
                .unwrap_or(true))
    {
        return Err("自定义子 Agent 模型缺少提供商或模型".to_string());
    }

    let context = &data.context;

    if context.trim_strategy != "summary" && context.trim_strategy != "recent" {
        return Err("上下文裁剪策略无效".to_string());
    }

    if context.budget_tokens > 0 && !(1_024..=1_000_000).contains(&context.budget_tokens) {
        return Err("上下文预算超出范围".to_string());
    }

    if context.max_output_tokens > 0 && !(64..=131_072).contains(&context.max_output_tokens) {
        return Err("最大输出 Token 超出范围".to_string());
    }

    let security = &data.security;
    let validate_policy = |file_mode: &str,
                           shell_mode: &str,
                           allow: Option<&Vec<String>>,
                           deny: Option<&Vec<String>>|
     -> Result<(), String> {
        if !matches!(file_mode, "write" | "read" | "deny") {
            return Err("文件工具权限配置无效".to_string());
        }

        if !matches!(shell_mode, "ask" | "allow" | "deny") {
            return Err("命令执行权限配置无效".to_string());
        }

        if allow.map(|list| list.len() > 50).unwrap_or(false)
            || deny.map(|list| list.len() > 50).unwrap_or(false)
        {
            return Err("命令规则数量超过上限".to_string());
        }

        Ok(())
    };

    validate_policy(
        &security.global.file_mode,
        &security.global.shell_mode,
        Some(&security.global.command_allowlist),
        Some(&security.global.command_denylist),
    )?;

    if security.workspaces.len() > 200 {
        return Err("工作区权限覆盖数量超过上限".to_string());
    }

    for (workspace, policy) in &security.workspaces {
        if workspace.trim().is_empty() {
            return Err("工作区权限路径不能为空".to_string());
        }

        validate_policy(&policy.file_mode, &policy.shell_mode, None, None)?;
    }

    if !matches!(data.appearance.theme.as_str(), "light" | "dark" | "system") {
        return Err("外观主题配置无效".to_string());
    }

    let observability = &data.observability;

    for value in [
        observability.input_per_million,
        observability.output_per_million,
        observability.cache_read_per_million,
        observability.cache_write_per_million,
    ] {
        if !value.is_finite() || !(0.0..=10_000.0).contains(&value) {
            return Err("成本单价超出范围".to_string());
        }
    }

    if !matches!(observability.currency.as_str(), "USD" | "CNY") {
        return Err("成本货币配置无效".to_string());
    }

    Ok(())
}

fn validate_sessions(sessions: &[AgentSession]) -> Result<(), String> {
    if sessions.len() > 1_000 {
        return Err("会话数量超过备份上限".to_string());
    }

    let mut ids = HashSet::new();

    for session in sessions {
        if !clean_id(&session.id) {
            return Err(format!("会话 ID 无效：{}", session.id));
        }

        if !ids.insert(session.id.clone()) {
            return Err(format!("会话 ID 重复：{}", session.id));
        }

        if session.messages.len() > 5_000 {
            return Err(format!("会话消息数量超过上限：{}", session.id));
        }

        for message in &session.messages {
            if !matches!(message.role.as_str(), "user" | "assistant") {
                return Err(format!("会话消息角色无效：{}", session.id));
            }
        }
    }

    Ok(())
}

fn validate_extensions(extensions: &HashMap<String, Vec<ExtensionItem>>) -> Result<(), String> {
    for (kind, items) in extensions {
        if !EXTENSION_KINDS.contains(&kind.as_str()) {
            return Err(format!("扩展类型无效：{kind}"));
        }

        if items.len() > 500 {
            return Err(format!("扩展数量超过上限：{kind}"));
        }

        let mut ids = HashSet::new();

        for item in items {
            if !valid_extension_id(&item.id) {
                return Err(format!("扩展 ID 无效：{kind}/{}", item.id));
            }

            if item.name.trim().is_empty() {
                return Err(format!("扩展名称不能为空：{kind}/{}", item.id));
            }

            if !ids.insert(item.id.clone()) {
                return Err(format!("扩展 ID 重复：{kind}/{}", item.id));
            }
        }
    }

    Ok(())
}

pub(super) fn validate_bundle(bundle: &BackupBundle) -> Result<(), String> {
    if bundle.format != BACKUP_FORMAT {
        return Err("备份格式不受支持".to_string());
    }

    if bundle.version > BACKUP_VERSION {
        return Err(format!("备份版本过高：{}", bundle.version));
    }

    validate_data(&bundle.data)?;
    validate_sessions(&bundle.sessions)?;
    validate_extensions(&bundle.extensions)?;
    Ok(())
}
