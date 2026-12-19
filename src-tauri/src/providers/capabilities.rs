use crate::storage::models::ApiProtocol;

fn default_levels() -> Vec<String> {
    vec!["Default".to_string()]
}

fn reasoning_levels(minimal: bool) -> Vec<String> {
    let mut levels = vec!["Default".to_string()];

    if minimal {
        levels.push("Minimal".to_string());
    }

    levels.push("Low".to_string());
    levels.push("Medium".to_string());
    levels.push("High".to_string());
    levels
}

pub fn thinking_levels_for_model(protocol: ApiProtocol, model_id: &str) -> Vec<String> {
    let id = model_id.trim().to_lowercase();

    if id.is_empty() {
        return default_levels();
    }

    match protocol {
        ApiProtocol::OpenAiChatCompletions | ApiProtocol::OpenAiResponse => {
            if id.starts_with("gpt-5") {
                return reasoning_levels(true);
            }

            let reasoning = id.starts_with("o1")
                || id.starts_with("o3")
                || id.starts_with("o4")
                || id.contains("codex")
                || id.contains("reasoning")
                || id.contains("deepseek");

            if reasoning {
                return reasoning_levels(false);
            }

            if id.contains("gemini-2.5") || id.contains("gemini-3") {
                return reasoning_levels(false);
            }

            default_levels()
        }
        ApiProtocol::AnthropicMessages => {
            let reasoning = id.contains("claude-3-7")
                || id.contains("claude-4")
                || id.contains("claude-opus-4")
                || id.contains("claude-sonnet-4")
                || id.contains("claude-haiku-4");

            if reasoning {
                return reasoning_levels(false);
            }

            default_levels()
        }
    }
}

pub fn apply_thinking_levels(protocol: ApiProtocol, model_id: &str, levels: &mut Vec<String>) {
    *levels = thinking_levels_for_model(protocol, model_id);
}
