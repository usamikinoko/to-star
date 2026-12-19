use crate::agent::models::AgentMessage;

pub struct ChatMessage {
    pub role: String,
    pub content: String,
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

pub fn window_messages(messages: &[AgentMessage]) -> Vec<ChatMessage> {
    if messages.len() <= MIN_RECENT {
        return messages
            .iter()
            .map(|message| ChatMessage {
                role: message.role.clone(),
                content: message.text.clone(),
            })
            .collect();
    }

    let mut used = 0usize;
    let mut split = messages.len();

    for index in (0..messages.len()).rev() {
        let cost = messages[index].text.chars().count() + 40;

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
            .map(|message| ChatMessage {
                role: message.role.clone(),
                content: message.text.clone(),
            })
            .collect();
    }

    let mut lines: Vec<String> = Vec::new();
    let mut summary_used = 0usize;

    for message in messages[..split].iter().rev() {
        let text = compact(&message.text);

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
        .map(|message| ChatMessage {
            role: message.role.clone(),
            content: message.text.clone(),
        })
        .collect();

    if lines.is_empty() {
        return recent;
    }

    lines.reverse();
    let summary = format!("{}\n{}", SUMMARY_PREFIX, lines.join("\n"));
    let mut result = vec![ChatMessage {
        role: "user".to_string(),
        content: summary,
    }];
    result.append(&mut recent);
    result
}
