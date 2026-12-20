use crate::agent::models::{AgentMessage, AgentSession, AgentSessionSummary};
use crate::agent::recorder::now_ms;
use crate::agent::store;
use serde::{Deserialize, Serialize};
use std::fs;
use tauri::{AppHandle, Manager};

const EXPORT_FORMAT: &str = "to-star.session";
const EXPORT_VERSION: u32 = 1;
const IMPORT_LIMIT_BYTES: usize = 4 * 1024 * 1024;
const IMPORT_MESSAGE_LIMIT: usize = 5_000;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionExport {
    pub format: String,
    pub version: u32,
    pub exported_at: u64,
    pub session: AgentSession,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionExportResult {
    pub filename: String,
    pub path: String,
    pub content: String,
}

fn export_filename(session: &AgentSession) -> String {
    let stem: String = session
        .title
        .trim()
        .chars()
        .filter(|ch| ch.is_alphanumeric() || matches!(ch, '-' | '_' | ' '))
        .take(32)
        .collect();
    let stem = stem.trim().replace(' ', "-");
    let safe = if stem.is_empty() {
        "session".to_string()
    } else {
        stem
    };
    format!("{safe}-{}.json", session.id)
}

pub fn export_session(app: &AppHandle, id: &str) -> Result<SessionExportResult, String> {
    let session = store::get_session(app, id)?;
    let filename = export_filename(&session);
    let envelope = SessionExport {
        format: EXPORT_FORMAT.to_string(),
        version: EXPORT_VERSION,
        exported_at: now_ms(),
        session,
    };
    let content = serde_json::to_string_pretty(&envelope)
        .map_err(|error| format!("序列化会话失败：{error}"))?;
    let directory = app
        .path()
        .app_data_dir()
        .map_err(|error| format!("无法获取数据目录：{error}"))?
        .join("exports");
    fs::create_dir_all(&directory).map_err(|error| format!("创建导出目录失败：{error}"))?;
    let path = directory.join(&filename);
    fs::write(&path, &content).map_err(|error| format!("写入导出文件失败：{error}"))?;
    Ok(SessionExportResult {
        filename,
        path: path.to_string_lossy().into_owned(),
        content,
    })
}

fn parse_import(payload: &str) -> Result<AgentSession, String> {
    if payload.len() > IMPORT_LIMIT_BYTES {
        return Err("导入内容超过 4MB 上限".to_string());
    }

    let trimmed = payload.trim();

    if trimmed.is_empty() {
        return Err("请选择会话文件或粘贴导出内容".to_string());
    }

    if let Ok(envelope) = serde_json::from_str::<SessionExport>(trimmed) {
        if envelope.format != EXPORT_FORMAT {
            return Err("会话导出格式不受支持".to_string());
        }

        return Ok(envelope.session);
    }

    serde_json::from_str::<AgentSession>(trimmed)
        .map_err(|_| "导入内容不是有效的会话 JSON".to_string())
}

fn valid_message(message: AgentMessage) -> Option<AgentMessage> {
    if message.role != "user" && message.role != "assistant" {
        return None;
    }

    Some(message)
}

pub fn import_session(app: &AppHandle, payload: &str) -> Result<AgentSessionSummary, String> {
    let imported = parse_import(payload)?;

    if imported.messages.len() > IMPORT_MESSAGE_LIMIT {
        return Err(format!("会话消息数量超过上限（{IMPORT_MESSAGE_LIMIT} 条）"));
    }

    let messages: Vec<AgentMessage> = imported
        .messages
        .into_iter()
        .filter_map(valid_message)
        .collect();

    if messages.is_empty() && imported.title.trim().is_empty() {
        return Err("会话内容为空".to_string());
    }

    let summary = store::create_session(app)?;
    let mut created = store::get_session(app, &summary.id)?;
    let title: String = imported.title.trim().chars().take(80).collect();
    created.title = if title.is_empty() {
        "导入的会话".to_string()
    } else {
        title
    };
    created.messages = messages;
    created.last_config = imported.last_config;
    created.archived = false;
    created.updated_at = now_ms();

    if let Err(error) = store::save_session(app, &created) {
        let _ = store::delete_session(app, &summary.id);
        return Err(error);
    }

    Ok(store::summary_of(&created))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_enveloped_and_direct_sessions() {
        let mut envelope = serde_json::json!({
            "format": EXPORT_FORMAT,
            "version": 1,
            "exportedAt": 1,
            "session": {
                "id": "old",
                "title": "测试",
                "updatedAt": 1,
                "workspace": "",
                "messages": []
            }
        });
        let parsed = parse_import(&envelope.to_string()).expect("envelope");
        assert_eq!(parsed.title, "测试");
        envelope["format"] = serde_json::json!("other");
        assert!(parse_import(&envelope.to_string()).is_err());
        let direct = serde_json::json!({
            "id": "old",
            "title": "直接",
            "updatedAt": 1,
            "workspace": "",
            "messages": []
        });
        assert_eq!(
            parse_import(&direct.to_string()).expect("direct").title,
            "直接"
        );
        assert!(parse_import("").is_err());
        assert!(parse_import("[]").is_err());
    }
}
