use super::logs_dir;
use crate::agent::util::now_ms;
use serde::Serialize;
use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

const CHAR_LIMIT: usize = 600_000;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LogExportResult {
    pub filename: String,
    pub path: String,
    pub content: String,
    pub line_count: usize,
}

fn is_delimiter(ch: char) -> bool {
    ch.is_whitespace() || matches!(ch, '"' | '\'' | ',' | ';' | ')' | ']' | '}' | '>')
}

fn starts_with_ignore_case(chars: &[char], index: usize, pattern: &str) -> bool {
    let mut cursor = index;

    for expected in pattern.chars() {
        let Some(current) = chars.get(cursor) else {
            return false;
        };

        if current.to_ascii_lowercase() != expected.to_ascii_lowercase() {
            return false;
        }

        cursor += 1;
    }

    true
}

fn consume_value(chars: &[char], mut cursor: usize) -> usize {
    while cursor < chars.len() && !is_delimiter(chars[cursor]) {
        cursor += 1;
    }

    cursor
}

pub fn redact_sensitive(text: &str, extra_keys: &[String]) -> String {
    let mut masked = text.to_string();

    for key in extra_keys {
        let trimmed = key.trim();

        if trimmed.len() >= 6 {
            masked = masked.replace(trimmed, "***");
        }
    }

    let chars: Vec<char> = masked.chars().collect();
    let markers = [
        "api_key=",
        "apikey=",
        "api-key=",
        "api_key:",
        "apikey:",
        "api-key:",
        "x-api-key:",
        "x-api-key=",
    ];
    let mut result = String::with_capacity(masked.len());
    let mut index = 0usize;

    while index < chars.len() {
        let ch = chars[index];
        let boundary = index == 0 || !chars[index - 1].is_ascii_alphanumeric();

        if boundary
            && ch == 's'
            && chars.get(index + 1) == Some(&'k')
            && chars.get(index + 2) == Some(&'-')
        {
            result.push_str("sk-***");
            index += 3;

            while index < chars.len()
                && (chars[index].is_ascii_alphanumeric() || matches!(chars[index], '_' | '-'))
            {
                index += 1;
            }

            continue;
        }

        if boundary && starts_with_ignore_case(&chars, index, "bearer ") {
            result.push_str("Bearer ***");
            index += 7;
            while index < chars.len() && chars[index] == ' ' {
                index += 1;
            }
            index = consume_value(&chars, index);
            continue;
        }

        if let Some(marker) = markers
            .iter()
            .find(|marker| boundary && starts_with_ignore_case(&chars, index, marker))
        {
            for expected in marker.chars() {
                result.push(expected);
            }
            index += marker.chars().count();
            while index < chars.len() && chars[index] == ' ' {
                result.push(' ');
                index += 1;
            }
            result.push_str("***");
            index = consume_value(&chars, index);
            continue;
        }

        result.push(ch);
        index += 1;
    }

    result
}

pub fn collect_logs(
    app: &AppHandle,
    extra_keys: &[String],
    redact: bool,
) -> Result<String, String> {
    let directory = logs_dir(app)?;
    let mut paths: Vec<PathBuf> = fs::read_dir(&directory)
        .map_err(|error| format!("读取日志目录失败：{error}"))?
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| path.extension().and_then(|value| value.to_str()) == Some("log"))
        .collect();
    paths.sort_by_key(|path| path.file_name().map(|name| name.to_os_string()));

    if paths.is_empty() {
        return Ok("暂无日志\n".to_string());
    }

    let mut output = String::new();
    let mut used_chars = 0usize;

    for path in paths {
        if used_chars >= CHAR_LIMIT {
            output.push_str("…（日志过长，已截断）\n");
            break;
        }

        let content = fs::read_to_string(&path).unwrap_or_default();
        let name = path
            .file_name()
            .and_then(|value| value.to_str())
            .unwrap_or("log");
        let header = format!("===== {name} =====\n");
        used_chars += header.chars().count();
        output.push_str(&header);
        let remaining = CHAR_LIMIT.saturating_sub(used_chars);
        let part: String = content.chars().take(remaining).collect();
        used_chars += part.chars().count();
        output.push_str(&part);

        if !part.ends_with('\n') {
            output.push('\n');
        }
    }

    if redact {
        Ok(redact_sensitive(&output, extra_keys))
    } else {
        Ok(output)
    }
}

pub fn export_logs(app: &AppHandle, extra_keys: &[String]) -> Result<LogExportResult, String> {
    let content = collect_logs(app, extra_keys, true)?;
    let filename = format!("to-star-logs-{}.log", now_ms());
    let directory = app
        .path()
        .app_data_dir()
        .map_err(|error| format!("无法获取数据目录：{error}"))?
        .join("exports");
    fs::create_dir_all(&directory).map_err(|error| format!("创建导出目录失败：{error}"))?;
    let path = directory.join(&filename);
    fs::write(&path, &content).map_err(|error| format!("写入日志文件失败：{error}"))?;
    Ok(LogExportResult {
        filename,
        path: path.to_string_lossy().into_owned(),
        line_count: content.lines().count(),
        content,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn redacts_common_secret_patterns() {
        let text = "Authorization: Bearer secret-token-123 api_key=my-secret-value key=sk-proj-abcdef123456 custom-key-123456";
        let output = redact_sensitive(text, &["custom-key-123456".to_string()]);
        assert!(!output.contains("secret-token-123"));
        assert!(!output.contains("my-secret-value"));
        assert!(!output.contains("sk-proj-abcdef123456"));
        assert!(!output.contains("custom-key-123456"));
        assert!(output.contains("Bearer ***"));
        assert!(output.contains("api_key=***"));
        assert!(output.contains("sk-***"));
    }
}
