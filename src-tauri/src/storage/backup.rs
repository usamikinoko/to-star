use super::backup_validate::validate_bundle;
use super::models::AppData;
use crate::agent::models::AgentSession;
use crate::extensions::ExtensionItem;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashMap;

pub const BACKUP_FORMAT: &str = "to-star.backup";
pub const BACKUP_VERSION: u32 = 1;
const MAX_BUNDLE_BYTES: usize = 32 * 1024 * 1024;

fn default_format() -> String {
    BACKUP_FORMAT.to_string()
}

fn default_version() -> u32 {
    BACKUP_VERSION
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupBundle {
    #[serde(default = "default_format")]
    pub format: String,
    #[serde(default = "default_version")]
    pub version: u32,
    #[serde(default)]
    pub created_at: u64,
    #[serde(default)]
    pub data: AppData,
    #[serde(default)]
    pub sessions: Vec<AgentSession>,
    #[serde(default)]
    pub extensions: HashMap<String, Vec<ExtensionItem>>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupInspection {
    pub format_version: u32,
    pub created_at: u64,
    pub migrated: bool,
    pub provider_count: usize,
    pub model_count: usize,
    pub session_count: usize,
    pub archived_count: usize,
    pub message_count: usize,
    pub extension_count: usize,
    pub extension_counts: HashMap<String, usize>,
    pub shortcut_count: usize,
    pub has_api_keys: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupCreateResult {
    pub filename: String,
    pub path: String,
    pub content: String,
    pub inspection: BackupInspection,
}

fn has_app_data_keys(value: &Value) -> bool {
    let Some(map) = value.as_object() else {
        return false;
    };

    [
        "providers",
        "shortcuts",
        "welcomeSelection",
        "multiAgent",
        "context",
        "security",
        "ui",
        "appearance",
        "observability",
    ]
    .iter()
    .any(|key| map.contains_key(*key))
}

pub fn parse_backup(payload: &str) -> Result<(BackupBundle, bool), String> {
    if payload.len() > MAX_BUNDLE_BYTES {
        return Err("备份文件超过 32MB 上限".to_string());
    }

    let trimmed = payload.trim();

    if trimmed.is_empty() {
        return Err("请选择备份文件或粘贴备份内容".to_string());
    }

    let value: Value =
        serde_json::from_str(trimmed).map_err(|_| "备份内容不是有效的 JSON".to_string())?;
    let Some(map) = value.as_object() else {
        return Err("备份内容不是有效的对象".to_string());
    };
    let version_hint = map.get("version").and_then(Value::as_u64).unwrap_or(0) as u32;
    let migrated = !map.contains_key("format") || version_hint != BACKUP_VERSION;

    let bundle = if let Some(format_value) = map.get("format") {
        let format = format_value.as_str().unwrap_or("");

        if format != BACKUP_FORMAT {
            return Err("备份格式不受支持".to_string());
        }

        let version = map.get("version").and_then(Value::as_u64).unwrap_or(0) as u32;

        if version > BACKUP_VERSION {
            return Err(format!("备份版本过高：{version}"));
        }

        let mut parsed: BackupBundle =
            serde_json::from_value(value).map_err(|error| format!("备份内容无法解析：{error}"))?;
        parsed.format = BACKUP_FORMAT.to_string();
        parsed.version = BACKUP_VERSION;
        parsed
    } else if map.contains_key("data") {
        let data = match map.get("data") {
            Some(raw) if !raw.is_null() => serde_json::from_value::<AppData>(raw.clone())
                .map_err(|error| format!("备份数据无法解析：{error}"))?,
            _ => AppData::default(),
        };
        let sessions = match map.get("sessions") {
            Some(raw) if !raw.is_null() => serde_json::from_value::<Vec<AgentSession>>(raw.clone())
                .map_err(|error| format!("备份会话无法解析：{error}"))?,
            _ => Vec::new(),
        };
        let extensions = match map.get("extensions") {
            Some(raw) if !raw.is_null() => {
                serde_json::from_value::<HashMap<String, Vec<ExtensionItem>>>(raw.clone())
                    .map_err(|error| format!("备份扩展无法解析：{error}"))?
            }
            _ => HashMap::new(),
        };
        let created_at = map
            .get("createdAt")
            .or_else(|| map.get("exportedAt"))
            .and_then(Value::as_u64)
            .unwrap_or(0);
        BackupBundle {
            format: BACKUP_FORMAT.to_string(),
            version: BACKUP_VERSION,
            created_at,
            data,
            sessions,
            extensions,
        }
    } else if has_app_data_keys(&value) {
        let data: AppData =
            serde_json::from_value(value).map_err(|error| format!("旧版数据无法迁移：{error}"))?;
        BackupBundle {
            format: BACKUP_FORMAT.to_string(),
            version: BACKUP_VERSION,
            created_at: 0,
            data,
            sessions: Vec::new(),
            extensions: HashMap::new(),
        }
    } else {
        return Err("无法识别的备份格式".to_string());
    };

    validate_bundle(&bundle)?;
    Ok((bundle, migrated))
}

pub fn inspect_bundle(bundle: &BackupBundle, migrated: bool) -> BackupInspection {
    let mut extension_counts = HashMap::new();
    let mut extension_count = 0usize;

    for (kind, items) in &bundle.extensions {
        extension_counts.insert(kind.clone(), items.len());
        extension_count += items.len();
    }

    let model_count = bundle
        .data
        .providers
        .iter()
        .map(|provider| provider.models.len())
        .sum();
    let archived_count = bundle
        .sessions
        .iter()
        .filter(|session| session.archived)
        .count();
    let message_count = bundle
        .sessions
        .iter()
        .map(|session| session.messages.len())
        .sum();

    BackupInspection {
        format_version: BACKUP_VERSION,
        created_at: bundle.created_at,
        migrated,
        provider_count: bundle.data.providers.len(),
        model_count,
        session_count: bundle.sessions.len(),
        archived_count,
        message_count,
        extension_count,
        extension_counts,
        shortcut_count: bundle.data.shortcuts.len(),
        has_api_keys: bundle
            .data
            .providers
            .iter()
            .any(|provider| !provider.api_key.trim().is_empty()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_backup_and_legacy_app_data() {
        let bundle = BackupBundle {
            format: BACKUP_FORMAT.to_string(),
            version: BACKUP_VERSION,
            created_at: 42,
            data: AppData::default(),
            sessions: vec![AgentSession {
                id: "session-1".to_string(),
                title: "测试".to_string(),
                updated_at: 1,
                messages: Vec::new(),
                workspace: String::new(),
                last_config: None,
                archived: false,
            }],
            extensions: HashMap::new(),
        };
        let payload = serde_json::to_string(&bundle).unwrap();
        let (parsed, migrated) = parse_backup(&payload).unwrap();
        assert!(!migrated);
        assert_eq!(parsed.sessions.len(), 1);
        let inspection = inspect_bundle(&parsed, migrated);
        assert_eq!(inspection.session_count, 1);
        assert_eq!(inspection.created_at, 42);

        let legacy = serde_json::to_string(&AppData::default()).unwrap();
        let (migrated_bundle, migrated_flag) = parse_backup(&legacy).unwrap();
        assert!(migrated_flag);
        assert_eq!(migrated_bundle.version, BACKUP_VERSION);
    }

    #[test]
    fn rejects_invalid_format_and_duplicate_sessions() {
        assert!(parse_backup("").is_err());
        assert!(parse_backup("[]").is_err());
        assert!(parse_backup(r#"{"format":"other","version":1}"#).is_err());
        assert!(parse_backup(r#"{"format":"to-star.backup","version":99}"#).is_err());

        let mut bundle = BackupBundle {
            format: BACKUP_FORMAT.to_string(),
            version: BACKUP_VERSION,
            created_at: 0,
            data: AppData::default(),
            sessions: Vec::new(),
            extensions: HashMap::new(),
        };
        let session = AgentSession {
            id: "dup".to_string(),
            title: String::new(),
            updated_at: 0,
            messages: Vec::new(),
            workspace: String::new(),
            last_config: None,
            archived: false,
        };
        bundle.sessions = vec![session.clone(), session];
        let payload = serde_json::to_string(&bundle).unwrap();
        assert!(parse_backup(&payload).is_err());
    }
}
