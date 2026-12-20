use crate::agent::models::{AgentSession, AgentSessionSummary};
use crate::agent::recorder::now_ms;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use tauri::{AppHandle, Manager};
use uuid::Uuid;

const SESSIONS_DIR: [&str; 2] = ["agent", "sessions"];
const SESSION_FILE: &str = "session.json";

fn valid_id(id: &str) -> Result<&str, String> {
    let value = id.trim();

    if value.is_empty()
        || value.len() > 64
        || !value
            .chars()
            .all(|ch| ch.is_ascii_alphanumeric() || ch == '-')
    {
        return Err(format!("会话 ID 无效：{id}"));
    }

    Ok(value)
}

fn sessions_root(app: &AppHandle) -> Result<PathBuf, String> {
    let directory = app
        .path()
        .app_data_dir()
        .map_err(|error| format!("无法获取数据目录：{error}"))?
        .join(SESSIONS_DIR[0])
        .join(SESSIONS_DIR[1]);
    fs::create_dir_all(&directory).map_err(|error| format!("无法创建会话目录：{error}"))?;
    Ok(directory)
}

fn session_dir(app: &AppHandle, id: &str) -> Result<PathBuf, String> {
    Ok(sessions_root(app)?.join(valid_id(id)?))
}

fn session_file(directory: &Path) -> PathBuf {
    directory.join(SESSION_FILE)
}

pub fn summary_of(session: &AgentSession) -> AgentSessionSummary {
    AgentSessionSummary {
        id: session.id.clone(),
        title: session.title.clone(),
        updated_at: session.updated_at,
        workspace: session.workspace.clone(),
        archived: session.archived,
    }
}

fn read_session_file(path: &Path) -> Result<AgentSession, String> {
    let content = fs::read_to_string(path).map_err(|error| format!("读取会话失败：{error}"))?;
    serde_json::from_str(&content).map_err(|error| format!("解析会话失败：{error}"))
}

fn write_session_file(path: &Path, session: &AgentSession) -> Result<(), String> {
    let directory = path.parent().ok_or_else(|| "会话路径无效".to_string())?;

    if !directory.is_dir() {
        return Err(format!("会话目录不存在：{}", session.id));
    }

    let content = serde_json::to_string_pretty(session)
        .map_err(|error| format!("序列化会话失败：{error}"))?;
    fs::write(path, content).map_err(|error| format!("写入会话失败：{error}"))
}

pub fn list_sessions(app: &AppHandle) -> Result<Vec<AgentSessionSummary>, String> {
    let root = sessions_root(app)?;
    let entries = fs::read_dir(&root).map_err(|error| format!("读取会话目录失败：{error}"))?;
    let mut summaries = Vec::new();

    for entry in entries.flatten() {
        let path = entry.path().join(SESSION_FILE);

        if !path.is_file() {
            continue;
        }

        if let Ok(session) = read_session_file(&path) {
            summaries.push(summary_of(&session));
        }
    }

    sort_summaries(&mut summaries);
    Ok(summaries)
}

fn sort_summaries(summaries: &mut [AgentSessionSummary]) {
    summaries.sort_by(|left, right| {
        right
            .updated_at
            .cmp(&left.updated_at)
            .then_with(|| right.id.cmp(&left.id))
    });
}

fn matches_keyword(session: &AgentSession, keyword: &str) -> bool {
    session.title.to_lowercase().contains(keyword)
        || session
            .messages
            .iter()
            .any(|message| message.role == "user" && message.text.to_lowercase().contains(keyword))
}

pub fn search_sessions(app: &AppHandle, keyword: &str) -> Result<Vec<AgentSessionSummary>, String> {
    let needle = keyword.trim().to_lowercase();

    if needle.is_empty() {
        return list_sessions(app);
    }

    let root = sessions_root(app)?;
    let entries = fs::read_dir(&root).map_err(|error| format!("读取会话目录失败：{error}"))?;
    let mut summaries = Vec::new();

    for entry in entries.flatten() {
        let path = entry.path().join(SESSION_FILE);

        if !path.is_file() {
            continue;
        }

        if let Ok(session) = read_session_file(&path)
            && matches_keyword(&session, &needle)
        {
            summaries.push(summary_of(&session));
        }
    }

    sort_summaries(&mut summaries);
    Ok(summaries)
}

pub fn create_session(app: &AppHandle) -> Result<AgentSessionSummary, String> {
    let root = sessions_root(app)?;
    let id = Uuid::new_v4().to_string();
    let directory = root.join(&id);
    fs::create_dir_all(&directory).map_err(|error| format!("创建会话目录失败：{error}"))?;
    let session = AgentSession {
        id,
        title: String::new(),
        updated_at: now_ms(),
        messages: Vec::new(),
        workspace: directory.to_string_lossy().into_owned(),
        last_config: None,
        archived: false,
    };
    write_session_file(&session_file(&directory), &session)?;
    Ok(summary_of(&session))
}

pub fn get_session(app: &AppHandle, id: &str) -> Result<AgentSession, String> {
    let directory = session_dir(app, id)?;
    let path = session_file(&directory);

    if !path.is_file() {
        return Err(format!("未找到会话：{id}"));
    }

    read_session_file(&path)
}

pub fn save_session(app: &AppHandle, session: &AgentSession) -> Result<(), String> {
    let directory = session_dir(app, &session.id)?;
    write_session_file(&session_file(&directory), session)
}

pub fn rename_session(
    app: &AppHandle,
    id: &str,
    title: &str,
) -> Result<AgentSessionSummary, String> {
    let trimmed = title.trim();

    if trimmed.is_empty() {
        return Err("会话名称不能为空".to_string());
    }

    let directory = session_dir(app, id)?;
    let path = session_file(&directory);

    if !path.is_file() {
        return Err(format!("未找到会话：{id}"));
    }

    let mut session = read_session_file(&path)?;
    session.title = trimmed.chars().take(80).collect();
    write_session_file(&path, &session)?;
    Ok(summary_of(&session))
}

pub fn replace_all_sessions(app: &AppHandle, sessions: &[AgentSession]) -> Result<(), String> {
    let root = sessions_root(app)?;

    for entry in fs::read_dir(&root)
        .map_err(|error| format!("读取会话目录失败：{error}"))?
        .flatten()
    {
        let path = entry.path();

        if path.is_dir() {
            fs::remove_dir_all(&path).map_err(|error| format!("清理会话目录失败：{error}"))?;
        }
    }

    for session in sessions {
        let id = valid_id(&session.id)?.to_string();
        let directory = root.join(&id);
        fs::create_dir_all(&directory).map_err(|error| format!("创建会话目录失败：{error}"))?;
        let mut restored = session.clone();
        restored.id = id;
        restored.workspace = directory.to_string_lossy().into_owned();
        write_session_file(&session_file(&directory), &restored)?;
    }

    Ok(())
}

pub fn set_session_archived(
    app: &AppHandle,
    id: &str,
    archived: bool,
) -> Result<AgentSessionSummary, String> {
    let directory = session_dir(app, id)?;
    let path = session_file(&directory);

    if !path.is_file() {
        return Err(format!("未找到会话：{id}"));
    }

    let mut session = read_session_file(&path)?;
    session.archived = archived;
    write_session_file(&path, &session)?;
    Ok(summary_of(&session))
}

pub fn undo_session_turn(app: &AppHandle, id: &str, index: usize) -> Result<AgentSession, String> {
    let directory = session_dir(app, id)?;
    let path = session_file(&directory);

    if !path.is_file() {
        return Err(format!("未找到会话：{id}"));
    }

    let mut session = read_session_file(&path)?;
    let Some(message) = session.messages.get(index) else {
        return Err("消息不存在".to_string());
    };

    if message.role != "user" {
        return Err("只能撤销用户消息所在轮次".to_string());
    }

    let end = session.messages[index + 1..]
        .iter()
        .position(|item| item.role == "user")
        .map(|offset| index + 1 + offset)
        .unwrap_or(session.messages.len());
    session.messages.drain(index..end);

    if session.messages.is_empty() {
        session.title.clear();
    }

    session.updated_at = now_ms();
    write_session_file(&path, &session)?;
    Ok(session)
}

pub fn delete_session(app: &AppHandle, id: &str) -> Result<(), String> {
    let directory = session_dir(app, id)?;

    if !directory.is_dir() {
        return Err(format!("未找到会话：{id}"));
    }

    fs::remove_dir_all(&directory).map_err(|error| format!("删除会话失败：{error}"))
}

pub fn reveal_session(app: &AppHandle, id: &str) -> Result<(), String> {
    let directory = session_dir(app, id)?;

    if !directory.is_dir() {
        return Err(format!("未找到会话：{id}"));
    }

    spawn_reveal(&directory)
}

fn spawn_reveal(directory: &Path) -> Result<(), String> {
    if cfg!(target_os = "windows") {
        Command::new("explorer")
            .arg("/select,")
            .arg(directory)
            .spawn()
            .map_err(|error| format!("打开会话目录失败：{error}"))?;
        return Ok(());
    }

    let opener = if cfg!(target_os = "macos") {
        "open"
    } else {
        "xdg-open"
    };
    Command::new(opener)
        .arg(directory)
        .spawn()
        .map_err(|error| format!("打开会话目录失败：{error}"))?;
    Ok(())
}
