use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

const CAVEMAN_SKILL: &str = include_str!("../../resources/caveman/SKILL.md");
const CAVEMAN_DESC: &str = "Ultra-compressed caveman communication mode. Cut output tokens while keeping full technical accuracy.";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExtensionItem {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub content: String,
    #[serde(default)]
    pub created_at: u64,
    #[serde(default)]
    pub updated_at: u64,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExtensionInput {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub content: String,
}

fn now_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|duration| duration.as_millis() as u64)
        .unwrap_or_default()
}

fn folder_for(kind: &str) -> Result<&'static str, String> {
    match kind {
        "skill" => Ok("skills"),
        "tool" => Ok("tools"),
        "prompt" => Ok("prompts"),
        "mcp" => Ok("mcp"),
        _ => Err(format!("未知拓展类型：{kind}")),
    }
}

fn valid_id(id: &str) -> Result<&str, String> {
    let value = id.trim();

    if value.is_empty()
        || value.len() > 64
        || !value
            .chars()
            .all(|ch| ch.is_ascii_lowercase() || ch.is_ascii_digit() || ch == '-' || ch == '_')
    {
        return Err("ID 仅支持小写字母、数字、短横杠和下划线".to_string());
    }

    Ok(value)
}

fn kind_dir(app: &AppHandle, kind: &str) -> Result<(PathBuf, bool), String> {
    let folder = folder_for(kind)?;
    let base = app
        .path()
        .app_data_dir()
        .map_err(|error| format!("无法获取数据目录：{error}"))?
        .join("extensions")
        .join(folder);
    let created = !base.is_dir();
    fs::create_dir_all(&base).map_err(|error| format!("创建拓展目录失败：{error}"))?;
    Ok((base, created))
}

fn seed_skill(directory: &PathBuf) -> Result<(), String> {
    let item = ExtensionItem {
        id: "caveman".to_string(),
        name: "Caveman".to_string(),
        description: CAVEMAN_DESC.to_string(),
        content: CAVEMAN_SKILL.to_string(),
        created_at: now_ms(),
        updated_at: now_ms(),
    };
    write_item(directory, &item)
}

fn write_item(directory: &PathBuf, item: &ExtensionItem) -> Result<(), String> {
    let path = directory.join(format!("{}.json", item.id));
    let content =
        serde_json::to_string_pretty(item).map_err(|error| format!("序列化拓展失败：{error}"))?;
    fs::write(path, content).map_err(|error| format!("写入拓展失败：{error}"))
}

fn read_item(path: &PathBuf) -> Option<ExtensionItem> {
    let content = fs::read_to_string(path).ok()?;
    serde_json::from_str::<ExtensionItem>(&content).ok()
}

pub fn list(app: &AppHandle, kind: &str) -> Result<Vec<ExtensionItem>, String> {
    let (directory, created) = kind_dir(app, kind)?;

    if kind == "skill" && created {
        seed_skill(&directory)?;
    }

    let entries = fs::read_dir(&directory).map_err(|error| format!("读取拓展目录失败：{error}"))?;
    let mut items: Vec<ExtensionItem> = entries
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| path.extension().and_then(|value| value.to_str()) == Some("json"))
        .filter_map(|path| read_item(&path))
        .collect();
    items.sort_by(|left, right| right.updated_at.cmp(&left.updated_at));
    Ok(items)
}

pub fn save(app: &AppHandle, kind: &str, input: ExtensionInput) -> Result<ExtensionItem, String> {
    let id = valid_id(&input.id)?.to_string();
    let name = input.name.trim().to_string();

    if name.is_empty() {
        return Err("名称不能为空".to_string());
    }

    let (directory, created) = kind_dir(app, kind)?;

    if kind == "skill" && created {
        seed_skill(&directory)?;
    }

    let path = directory.join(format!("{id}.json"));
    let existing = read_item(&path);
    let now = now_ms();
    let item = ExtensionItem {
        id,
        name,
        description: input.description.trim().to_string(),
        content: input.content,
        created_at: existing.as_ref().map(|item| item.created_at).unwrap_or(now),
        updated_at: now,
    };
    write_item(&directory, &item)?;
    Ok(item)
}

pub fn replace_all(app: &AppHandle, kind: &str, items: &[ExtensionItem]) -> Result<(), String> {
    folder_for(kind)?;
    let (directory, _) = kind_dir(app, kind)?;
    let entries = fs::read_dir(&directory).map_err(|error| format!("读取扩展目录失败：{error}"))?;

    for entry in entries.flatten() {
        let path = entry.path();

        if path.extension().and_then(|value| value.to_str()) == Some("json") {
            fs::remove_file(&path).map_err(|error| format!("清理扩展文件失败：{error}"))?;
        }
    }

    for item in items {
        let id = valid_id(&item.id)?.to_string();
        let name = item.name.trim().to_string();

        if name.is_empty() {
            return Err("扩展名称不能为空".to_string());
        }

        let normalized = ExtensionItem {
            id,
            name,
            description: item.description.clone(),
            content: item.content.clone(),
            created_at: item.created_at,
            updated_at: item.updated_at,
        };
        write_item(&directory, &normalized)?;
    }

    Ok(())
}

pub fn delete(app: &AppHandle, kind: &str, id: &str) -> Result<(), String> {
    let id = valid_id(id)?;
    let (directory, _) = kind_dir(app, kind)?;
    let path = directory.join(format!("{id}.json"));

    if !path.is_file() {
        return Err(format!("未找到拓展：{id}"));
    }

    fs::remove_file(path).map_err(|error| format!("删除拓展失败：{error}"))
}
