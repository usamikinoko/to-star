use crate::agent::models::{AgentContextInfo, AgentMessage, ToolCall};
use crate::storage::models::ContextConfig;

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

pub struct ContextWindow {
    pub messages: Vec<ChatMessage>,
    pub info: AgentContextInfo,
}

const SUMMARY_PREFIX: &str = "[较早对话的摘要]";
const MIN_RECENT: usize = 8;
pub const AUTO_BUDGET_TOKENS: u64 = 16_000;
const MIN_BUDGET_TOKENS: u64 = 1_024;
const MAX_BUDGET_TOKENS: u64 = 1_000_000;
const MESSAGE_OVERHEAD_TOKENS: u64 = 6;
const SUMMARY_LIMIT_TOKENS: u64 = 600;
const LINE_LIMIT_CHARS: usize = 140;

pub fn estimate_tokens(text: &str) -> u64 {
    let mut ascii = 0u64;
    let mut wide = 0u64;

    for ch in text.chars() {
        if ch.is_ascii() {
            ascii += 1;
        } else {
            wide += 1;
        }
    }

    ascii.div_ceil(4).saturating_add(wide)
}

pub fn resolve_output_tokens(model_output: u64, config: &ContextConfig) -> u64 {
    if config.max_output_tokens == 0 {
        return model_output;
    }

    if model_output == 0 {
        config.max_output_tokens
    } else {
        config.max_output_tokens.min(model_output)
    }
}

pub fn resolve_budget_tokens(model_context: u64, model_output: u64, config: &ContextConfig) -> u64 {
    if config.budget_tokens > 0 {
        return config
            .budget_tokens
            .clamp(MIN_BUDGET_TOKENS, MAX_BUDGET_TOKENS);
    }

    let output = resolve_output_tokens(model_output, config);
    let reserve = output.max(2_048).saturating_add(512);
    let auto = if model_context > 0 {
        model_context.saturating_sub(reserve)
    } else {
        AUTO_BUDGET_TOKENS
    };

    auto.clamp(2_048, AUTO_BUDGET_TOKENS)
}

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

fn message_cost(message: &AgentMessage) -> u64 {
    estimate_tokens(&message_text(message)).saturating_add(MESSAGE_OVERHEAD_TOKENS)
}

fn content_cost(role: &str, content: &str) -> u64 {
    estimate_tokens(role)
        .saturating_add(estimate_tokens(content))
        .saturating_add(MESSAGE_OVERHEAD_TOKENS)
}

fn estimated_total(messages: &[ChatMessage]) -> u64 {
    messages
        .iter()
        .map(|message| {
            let tool_cost: u64 = message
                .tool_calls
                .iter()
                .map(|call| {
                    estimate_tokens(&call.name).saturating_add(estimate_tokens(&call.arguments))
                })
                .sum();
            content_cost(&message.role, &message.content).saturating_add(tool_cost)
        })
        .sum()
}

pub fn context_window(
    messages: &[AgentMessage],
    model_context: u64,
    model_output: u64,
    config: &ContextConfig,
) -> ContextWindow {
    let budget = resolve_budget_tokens(model_context, model_output, config);
    let strategy = if config.trim_strategy == "recent" {
        "recent"
    } else {
        "summary"
    };
    let total = messages.len();
    let mut split = if total <= MIN_RECENT { 0 } else { total };

    if total > MIN_RECENT {
        let mut used = 0u64;

        for index in (0..total).rev() {
            let cost = message_cost(&messages[index]);

            if used.saturating_add(cost) > budget && total - index > MIN_RECENT {
                split = index + 1;
                break;
            }

            used = used.saturating_add(cost);
            split = index;
        }
    }

    if split == 0 {
        let converted = messages
            .iter()
            .map(|message| ChatMessage::text(&message.role, message_text(message)))
            .collect::<Vec<_>>();
        let estimated = estimated_total(&converted);
        return ContextWindow {
            messages: converted,
            info: AgentContextInfo {
                budget_tokens: budget,
                estimated_tokens: estimated,
                included_messages: total,
                trimmed_messages: 0,
                strategy: strategy.to_string(),
            },
        };
    }

    let mut recent = messages[split..]
        .iter()
        .map(|message| ChatMessage::text(&message.role, message_text(message)))
        .collect::<Vec<_>>();
    let mut summary_lines: Vec<String> = Vec::new();

    if strategy == "summary" {
        let mut summary_used = 0u64;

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
            let line = format!("{}：{}", role, truncate_chars(&text, LINE_LIMIT_CHARS));
            let cost = estimate_tokens(&line);

            if summary_used.saturating_add(cost) > SUMMARY_LIMIT_TOKENS {
                break;
            }

            summary_used = summary_used.saturating_add(cost);
            summary_lines.push(line);
        }
    }

    let trimmed_messages = split;

    if !summary_lines.is_empty() {
        summary_lines.reverse();
        let summary = format!("{}\n{}", SUMMARY_PREFIX, summary_lines.join("\n"));
        let mut combined = vec![ChatMessage::text("user", summary)];
        combined.append(&mut recent);
        recent = combined;
    }

    let estimated = estimated_total(&recent);
    let included_messages = recent.len();

    ContextWindow {
        messages: recent,
        info: AgentContextInfo {
            budget_tokens: budget,
            estimated_tokens: estimated,
            included_messages,
            trimmed_messages,
            strategy: strategy.to_string(),
        },
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::agent::models::AgentMessage;

    fn message(role: &str, text: &str) -> AgentMessage {
        AgentMessage {
            role: role.to_string(),
            text: text.to_string(),
            steps: None,
            segments: None,
            usage: None,
            started_at: None,
            finished_at: None,
            duration_ms: None,
            thinking_ms: None,
            model: None,
            stopped: false,
            context: None,
            trace: None,
        }
    }

    #[test]
    fn keeps_short_conversation() {
        let messages = vec![
            message("user", "你好"),
            message("assistant", "你好，有什么可以帮你？"),
        ];
        let window = context_window(&messages, 128_000, 8_192, &ContextConfig::default());
        assert_eq!(window.messages.len(), 2);
        assert_eq!(window.info.trimmed_messages, 0);
        assert_eq!(window.info.strategy, "summary");
    }

    #[test]
    fn trims_with_summary_and_recent_strategy() {
        let messages: Vec<AgentMessage> = (0..12)
            .map(|index| {
                message(
                    if index % 2 == 0 { "user" } else { "assistant" },
                    &format!("第{index}条{}", "历史对话内容".repeat(20)),
                )
            })
            .collect();
        let mut config = ContextConfig {
            budget_tokens: 1024,
            trim_strategy: "summary".to_string(),
            max_output_tokens: 0,
            prompt_cache: true,
        };
        let summary = context_window(&messages, 128_000, 0, &config);
        assert_eq!(summary.messages.len(), 9);
        assert_eq!(summary.info.trimmed_messages, 4);
        assert!(summary.messages[0].content.starts_with(SUMMARY_PREFIX));

        config.trim_strategy = "recent".to_string();
        let recent = context_window(&messages, 128_000, 0, &config);
        assert_eq!(recent.messages.len(), 8);
        assert_eq!(recent.info.trimmed_messages, 4);
        assert_eq!(recent.info.strategy, "recent");
    }

    #[test]
    fn resolves_budget_and_output_limits() {
        let mut config = ContextConfig {
            budget_tokens: 0,
            trim_strategy: "summary".to_string(),
            max_output_tokens: 512,
            prompt_cache: true,
        };
        assert_eq!(resolve_output_tokens(4096, &config), 512);
        assert_eq!(resolve_output_tokens(256, &config), 256);
        assert_eq!(
            resolve_budget_tokens(128_000, 8192, &config),
            AUTO_BUDGET_TOKENS
        );
        config.budget_tokens = 4096;
        assert_eq!(resolve_budget_tokens(8_000, 8192, &config), 4096);
    }
}
