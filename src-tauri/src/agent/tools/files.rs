use super::paths::{check_relative, display_relative, existing, is_session_file, target};
use serde_json::Value;
use std::fs;
use std::path::Path;

const MAX_ENTRIES: usize = 400;
const MAX_READ_CHARS: usize = 24_000;
const MAX_LIST_BYTES: usize = 24_000;

fn text_arg<'a>(args: &'a Value, key: &str) -> Option<&'a str> {
    args.get(key).and_then(Value::as_str)
}

fn required<'a>(args: &'a Value, key: &str) -> Result<&'a str, String> {
    text_arg(args, key)
        .filter(|value| !value.trim().is_empty())
        .ok_or_else(|| format!("缺少参数：{key}"))
}

fn clip(text: &str, limit: usize) -> String {
    if text.chars().count() <= limit {
        return text.to_string();
    }

    let mut value: String = text.chars().take(limit).collect();
    value.push_str("\n…（内容过长，已截断）");
    value
}

fn walk(
    root: &Path,
    dir: &Path,
    recursive: bool,
    entries: &mut Vec<String>,
    bytes: &mut usize,
) -> Result<(), String> {
    if entries.len() >= MAX_ENTRIES {
        return Ok(());
    }

    let reader = fs::read_dir(dir).map_err(|error| format!("读取目录失败：{error}"))?;
    let mut items: Vec<_> = reader.flatten().collect();
    items.sort_by_key(|entry| entry.file_name());

    for entry in items {
        if entries.len() >= MAX_ENTRIES {
            break;
        }

        let path = entry.path();
        let relative = display_relative(root, &path);
        let metadata = entry
            .metadata()
            .map_err(|error| format!("读取元数据失败：{error}"))?;
        let line = if metadata.is_dir() {
            format!("{relative}/")
        } else {
            format!("{relative} ({} bytes)", metadata.len())
        };
        *bytes += line.chars().count() + 1;

        if *bytes > MAX_LIST_BYTES {
            entries.push("…（目录项过多，已截断）".to_string());
            return Ok(());
        }

        entries.push(line);

        if recursive && metadata.is_dir() && !path.is_symlink() {
            walk(root, &path, true, entries, bytes)?;
        }
    }

    Ok(())
}

pub fn list_files(root: &Path, args: &Value) -> Result<String, String> {
    let raw = text_arg(args, "path").unwrap_or(".");
    let relative = if raw.trim().is_empty() || raw.trim() == "." {
        ".".to_string()
    } else {
        raw.to_string()
    };
    let dir = if relative == "." {
        root.to_path_buf()
    } else {
        existing(root, &relative)?
    };

    if !dir.is_dir() {
        return Err(format!("不是目录：{relative}"));
    }

    let recursive = args
        .get("recursive")
        .and_then(Value::as_bool)
        .unwrap_or(false);
    let mut entries = Vec::new();
    let mut bytes = 0usize;
    walk(root, &dir, recursive, &mut entries, &mut bytes)?;

    if entries.is_empty() {
        return Ok("（空目录）".to_string());
    }

    Ok(entries.join("\n"))
}

pub fn read_file(root: &Path, args: &Value) -> Result<String, String> {
    let raw = required(args, "path")?;
    let path = existing(root, raw)?;

    if !path.is_file() {
        return Err(format!("不是文件：{raw}"));
    }

    let content = fs::read_to_string(&path).map_err(|error| format!("读取文件失败：{error}"))?;
    let lines: Vec<&str> = content.lines().collect();
    let start = args
        .get("start_line")
        .and_then(Value::as_u64)
        .map(|value| value.max(1) as usize)
        .unwrap_or(1);
    let end = args
        .get("end_line")
        .and_then(Value::as_u64)
        .map(|value| value as usize)
        .unwrap_or(lines.len());

    if start > lines.len() || start > end {
        return Err(format!("行范围无效：{start}-{end}"));
    }

    let last = end.min(lines.len());
    let selected = lines[start - 1..last]
        .iter()
        .enumerate()
        .map(|(index, line)| format!("{}: {}", start + index, line))
        .collect::<Vec<_>>()
        .join("\n");

    let header = format!("{}（{}/{} 行）\n", raw, last - start + 1, lines.len());
    Ok(clip(&format!("{header}{selected}"), MAX_READ_CHARS))
}

pub fn write_file(root: &Path, args: &Value) -> Result<String, String> {
    let raw = required(args, "path")?;
    let content = text_arg(args, "content").ok_or_else(|| "缺少参数：content".to_string())?;
    let clean = check_relative(raw)?;
    let path = target(root, raw)?;

    if is_session_file(root, &path, raw) {
        return Err("不能修改会话元数据文件".to_string());
    }

    if path.is_dir() {
        return Err(format!("目标是目录：{raw}"));
    }

    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|error| format!("创建目录失败：{error}"))?;
    }

    fs::write(&path, content).map_err(|error| format!("写入文件失败：{error}"))?;
    Ok(format!(
        "已写入 {}（{} 字符）",
        display_relative(root, &root.join(clean)),
        content.chars().count()
    ))
}

pub fn edit_file(root: &Path, args: &Value) -> Result<String, String> {
    let raw = required(args, "path")?;
    let old_text = required(args, "old_text")?;
    let new_text = text_arg(args, "new_text").ok_or_else(|| "缺少参数：new_text".to_string())?;
    let path = existing(root, raw)?;

    if is_session_file(root, &path, raw) {
        return Err("不能修改会话元数据文件".to_string());
    }

    if !path.is_file() {
        return Err(format!("不是文件：{raw}"));
    }

    let content = fs::read_to_string(&path).map_err(|error| format!("读取文件失败：{error}"))?;

    if !content.contains(old_text) {
        return Err("未找到要替换的文本".to_string());
    }

    let replace_all = args
        .get("replace_all")
        .and_then(Value::as_bool)
        .unwrap_or(false);
    let (updated, count) = if replace_all {
        let count = content.matches(old_text).count();
        (content.replace(old_text, new_text), count)
    } else {
        (content.replacen(old_text, new_text, 1), 1)
    };
    fs::write(&path, updated).map_err(|error| format!("写入文件失败：{error}"))?;
    Ok(format!("已编辑 {raw}（替换 {count} 处）"))
}

pub fn mkdir(root: &Path, args: &Value) -> Result<String, String> {
    let raw = required(args, "path")?;
    let clean = check_relative(raw)?;
    let path = target(root, raw)?;

    if is_session_file(root, &path, raw) {
        return Err("路径无效".to_string());
    }

    fs::create_dir_all(&path).map_err(|error| format!("创建目录失败：{error}"))?;
    Ok(format!("已创建目录 {}", clean.to_string_lossy()))
}

pub fn move_path(root: &Path, args: &Value) -> Result<String, String> {
    let from_raw = required(args, "from")?;
    let to_raw = required(args, "to")?;
    let from = existing(root, from_raw)?;
    let to_clean = check_relative(to_raw)?;
    let to = target(root, to_raw)?;

    if from == root || is_session_file(root, &from, from_raw) || is_session_file(root, &to, to_raw)
    {
        return Err("不能移动会话目录或元数据文件".to_string());
    }

    if to.exists() {
        return Err(format!("目标已存在：{to_raw}"));
    }

    if let Some(parent) = to.parent() {
        fs::create_dir_all(parent).map_err(|error| format!("创建目录失败：{error}"))?;
    }

    fs::rename(&from, &to).map_err(|error| format!("移动失败：{error}"))?;
    Ok(format!(
        "已移动 {from_raw} -> {}",
        to_clean.to_string_lossy()
    ))
}

pub fn copy_path(root: &Path, args: &Value) -> Result<String, String> {
    let from_raw = required(args, "from")?;
    let to_raw = required(args, "to")?;
    let from = existing(root, from_raw)?;
    let to_clean = check_relative(to_raw)?;
    let to = target(root, to_raw)?;

    if is_session_file(root, &to, to_raw) {
        return Err("不能覆盖会话元数据文件".to_string());
    }

    if to.exists() {
        return Err(format!("目标已存在：{to_raw}"));
    }

    if let Some(parent) = to.parent() {
        fs::create_dir_all(parent).map_err(|error| format!("创建目录失败：{error}"))?;
    }

    if from.is_dir() {
        copy_dir(&from, &to)?;
    } else {
        fs::copy(&from, &to).map_err(|error| format!("复制失败：{error}"))?;
    }

    Ok(format!(
        "已复制 {from_raw} -> {}",
        to_clean.to_string_lossy()
    ))
}

fn copy_dir(from: &Path, to: &Path) -> Result<(), String> {
    fs::create_dir_all(to).map_err(|error| format!("创建目录失败：{error}"))?;

    for entry in fs::read_dir(from)
        .map_err(|error| format!("读取目录失败：{error}"))?
        .flatten()
    {
        let source = entry.path();
        let dest = to.join(entry.file_name());

        if source.is_dir() {
            copy_dir(&source, &dest)?;
        } else {
            fs::copy(&source, &dest).map_err(|error| format!("复制失败：{error}"))?;
        }
    }

    Ok(())
}

pub fn delete_path(root: &Path, args: &Value) -> Result<String, String> {
    let raw = required(args, "path")?;
    let path = existing(root, raw)?;

    if path == root || is_session_file(root, &path, raw) {
        return Err("不能删除会话目录或元数据文件".to_string());
    }

    if path.is_dir() {
        fs::remove_dir_all(&path).map_err(|error| format!("删除目录失败：{error}"))?;
    } else {
        fs::remove_file(&path).map_err(|error| format!("删除文件失败：{error}"))?;
    }

    Ok(format!("已删除 {raw}"))
}
