use crate::agent::models::{AgentMessage, ToolCall};

#[derive(Debug, Clone)]
pub struct ChatMessage {
    pub role: String,
    pub content: String,
    pub tool_calls: Vec<ToolCall>,
    pub tool_call_id: Option<String>,
}

impl ChatMessage {
    pub fn text(role: &str, content: impl Into<String>) -> Self {
        Self {
            role: role.to_string(),
            content: content.into(),
            tool_calls: Vec::new(),
            tool_call_id: None,
        }
    }

    pub fn tool_result(tool_call_id: &str, content: impl Into<String>) -> Self {
        Self {
            role: "tool".to_string(),
            content: content.into(),
            tool_calls: Vec::new(),
            tool_call_id: Some(tool_call_id.to_string()),
        }
    }
}

const SUMMARY_PREFIX: &str = "[较早对话的摘要]";
const WINDOW_CHARS: usize = 36_000;
const MIN_RECENT: usize = 8;
const SUMMARY_LIMIT: usize = 1_800;
const LINE_LIMIT: usize = 140;

fn truncate_chars(text: &str, limit: usize) -> String {
    if text.chars().count() <= limit {
        return text.to_string();
    }

    let mut value: String = text.chars().take(limit).collect();
    value.push('…');
    value
}

fn compact(text: &str) -> String {
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn message_text(message: &AgentMessage) -> String {
    if message.role == "assistant" {
        if let Some(segments) = &message.segments {
            let text = segments
                .iter()
                .filter_map(|segment| {
                    let trimmed = segment.text.trim();
                    if trimmed.is_empty() {
                        None
                    } else {
                        Some(trimmed)
                    }
                })
                .collect::<Vec<_>>()
                .join("\n\n");

            if !text.is_empty() {
                return text;
            }
        }
    }

    message.text.clone()
}

pub fn window_messages(messages: &[AgentMessage]) -> Vec<ChatMessage> {
    if messages.len() <= MIN_RECENT {
        return messages
            .iter()
            .map(|message| ChatMessage::text(&message.role, message_text(message)))
            .collect();
    }

    let mut used = 0usize;
    let mut split = messages.len();

    for index in (0..messages.len()).rev() {
        let cost = message_text(&messages[index]).chars().count() + 40;

        if used + cost > WINDOW_CHARS && messages.len() - index >= MIN_RECENT {
            split = index + 1;
            break;
        }

        used += cost;
        split = index;
    }

    if split == 0 {
        return messages
            .iter()
            .map(|message| ChatMessage::text(&message.role, message_text(message)))
            .collect();
    }

    let mut lines: Vec<String> = Vec::new();
    let mut summary_used = 0usize;

    for message in messages[..split].iter().rev() {
        let text = compact(&message_text(message));

        if text.is_empty() {
            continue;
        }

        let role = if message.role == "user" {
            "用户"
        } else {
            "助手"
        };
        let line = format!("{}：{}", role, truncate_chars(&text, LINE_LIMIT));

        if summary_used + line.chars().count() > SUMMARY_LIMIT {
            break;
        }

        summary_used += line.chars().count();
        lines.push(line);
    }

    let mut recent: Vec<ChatMessage> = messages[split..]
        .iter()
        .map(|message| ChatMessage::text(&message.role, message_text(message)))
        .collect();

    if lines.is_empty() {
        return recent;
    }

    lines.reverse();
    let summary = format!("{}\n{}", SUMMARY_PREFIX, lines.join("\n"));
    let mut result = vec![ChatMessage::text("user", summary)];
    result.append(&mut recent);
    result
}
