use crate::agent::models::{AgentStreamEvent, AgentUsage};
use crate::agent::recorder::Recorder;
use crate::storage::models::ApiProtocol;
use serde_json::Value;
use tauri::{AppHandle, Emitter};

pub struct Parser<'a> {
    app: &'a AppHandle,
    session_id: &'a str,
    protocol: ApiProtocol,
    recorder: &'a mut Recorder,
}

fn number(value: Option<&Value>) -> u64 {
    value
        .and_then(|item| {
            item.as_u64().or_else(|| {
                item.as_f64()
                    .filter(|number| number.is_finite() && *number > 0.0)
                    .map(|number| number as u64)
            })
        })
        .unwrap_or(0)
}

impl<'a> Parser<'a> {
    pub fn new(
        app: &'a AppHandle,
        session_id: &'a str,
        protocol: ApiProtocol,
        recorder: &'a mut Recorder,
    ) -> Self {
        Self {
            app,
            session_id,
            protocol,
            recorder,
        }
    }

    fn emit(&self, kind: &str, text: &str) {
        let payload = AgentStreamEvent {
            kind: kind.to_string(),
            session_id: self.session_id.to_string(),
            text: text.to_string(),
        };
        let _ = self.app.emit("agent-event", payload);
    }

    fn thinking(&mut self, text: &str) {
        if text.is_empty() {
            return;
        }

        self.recorder.thinking(text);
        self.emit("thinking", text);
    }

    fn delta(&mut self, text: &str) {
        if text.is_empty() {
            return;
        }

        self.recorder.delta(text);
        self.emit("delta", text);
    }

    fn merge_usage(
        &mut self,
        input: u64,
        output: u64,
        cache_read: u64,
        cache_write: u64,
        reasoning: u64,
    ) {
        self.recorder.merge_usage(&AgentUsage {
            input,
            output,
            cache_read,
            cache_write,
            reasoning,
            total_tokens: 0,
        });
    }

    fn apply_chat_usage(&mut self, usage: &Value) {
        let prompt = number(usage.get("prompt_tokens"));
        let completion = number(usage.get("completion_tokens"));
        let cached = number(
            usage
                .get("prompt_tokens_details")
                .and_then(|details| details.get("cached_tokens")),
        );
        let reasoning = number(
            usage
                .get("completion_tokens_details")
                .and_then(|details| details.get("reasoning_tokens")),
        );
        self.merge_usage(
            prompt.saturating_sub(cached),
            completion,
            cached,
            0,
            reasoning,
        );
    }

    fn apply_responses_usage(&mut self, usage: &Value) {
        let input = number(usage.get("input_tokens"));
        let output = number(usage.get("output_tokens"));
        let cached = number(
            usage
                .get("input_tokens_details")
                .and_then(|details| details.get("cached_tokens")),
        );
        let reasoning = number(
            usage
                .get("output_tokens_details")
                .and_then(|details| details.get("reasoning_tokens")),
        );
        self.merge_usage(input.saturating_sub(cached), output, cached, 0, reasoning);
    }

    fn apply_anthropic_usage(&mut self, usage: &Value) {
        self.merge_usage(
            number(usage.get("input_tokens")),
            number(usage.get("output_tokens")),
            number(usage.get("cache_read_input_tokens")),
            number(usage.get("cache_creation_input_tokens")),
            0,
        );
    }

    fn handle_chat_delta(&mut self, delta: Option<&Value>) {
        let Some(delta) = delta else {
            return;
        };

        for key in ["reasoning_content", "reasoning", "thinking"] {
            if let Some(text) = delta.get(key).and_then(Value::as_str) {
                self.thinking(text);
            }
        }

        match delta.get("content") {
            Some(Value::String(text)) => self.delta(text),
            Some(Value::Array(parts)) => {
                for part in parts {
                    if part.get("type").and_then(Value::as_str) != Some("text") {
                        continue;
                    }

                    if let Some(text) = part.get("text").and_then(Value::as_str) {
                        self.delta(text);
                    }
                }
            }
            _ => {}
        }
    }

    fn error_message(value: &Value, fallback: &str) -> String {
        value
            .get("error")
            .and_then(|error| {
                error
                    .as_str()
                    .or_else(|| error.get("message").and_then(Value::as_str))
            })
            .or_else(|| value.get("message").and_then(Value::as_str))
            .unwrap_or(fallback)
            .to_string()
    }

    pub fn handle_payload(&mut self, event_name: &str, data: &str) -> Result<(), String> {
        if data.is_empty() || data == "[DONE]" {
            return Ok(());
        }

        let value = match serde_json::from_str::<Value>(data) {
            Ok(value) => value,
            Err(_) => return Ok(()),
        };

        if let Some(error) = value.get("error").filter(|item| !item.is_null()) {
            let message = error
                .as_str()
                .map(str::to_string)
                .or_else(|| {
                    error
                        .get("message")
                        .and_then(Value::as_str)
                        .map(str::to_string)
                })
                .unwrap_or_else(|| "请求失败".to_string());
            return Err(message);
        }

        match self.protocol {
            ApiProtocol::OpenAiChatCompletions => {
                if let Some(usage) = value.get("usage").filter(|item| !item.is_null()) {
                    self.apply_chat_usage(usage);
                }

                let choice = value
                    .get("choices")
                    .and_then(Value::as_array)
                    .and_then(|items| items.first());
                let delta = choice
                    .and_then(|item| item.get("delta"))
                    .or_else(|| choice.and_then(|item| item.get("message")));
                self.handle_chat_delta(delta);
            }
            ApiProtocol::OpenAiResponse => {
                let kind = value
                    .get("type")
                    .and_then(Value::as_str)
                    .unwrap_or(event_name);

                match kind {
                    "response.completed" | "response.done" => {
                        if let Some(usage) = value
                            .get("response")
                            .and_then(|response| response.get("usage"))
                            .filter(|item| !item.is_null())
                        {
                            self.apply_responses_usage(usage);
                        }
                    }
                    "response.failed" | "error" => {
                        let response = value
                            .get("response")
                            .and_then(|item| item.get("error"))
                            .and_then(|error| error.get("message"))
                            .and_then(Value::as_str);
                        return Err(response.unwrap_or("模型返回错误").to_string());
                    }
                    other if other.ends_with(".delta") => {
                        if let Some(text) = value.get("delta").and_then(Value::as_str) {
                            if other.contains("reasoning") {
                                self.thinking(text);
                            } else if other.contains("output_text") || other.contains("text") {
                                self.delta(text);
                            }
                        }
                    }
                    _ => {}
                }
            }
            ApiProtocol::AnthropicMessages => {
                let kind = value
                    .get("type")
                    .and_then(Value::as_str)
                    .unwrap_or(event_name);

                match kind {
                    "message_start" => {
                        if let Some(usage) = value
                            .get("message")
                            .and_then(|message| message.get("usage"))
                            .filter(|item| !item.is_null())
                        {
                            self.apply_anthropic_usage(usage);
                        }
                    }
                    "message_delta" => {
                        if let Some(usage) = value.get("usage").filter(|item| !item.is_null()) {
                            self.apply_anthropic_usage(usage);
                        }
                    }
                    "content_block_start" => {
                        if let Some(block) = value.get("content_block") {
                            match block.get("type").and_then(Value::as_str) {
                                Some("thinking") => {
                                    if let Some(text) =
                                        block.get("thinking").and_then(Value::as_str)
                                    {
                                        self.thinking(text);
                                    }
                                }
                                Some("text") => {
                                    if let Some(text) = block.get("text").and_then(Value::as_str) {
                                        self.delta(text);
                                    }
                                }
                                _ => {}
                            }
                        }
                    }
                    "content_block_delta" => {
                        if let Some(delta) = value.get("delta") {
                            match delta.get("type").and_then(Value::as_str) {
                                Some("thinking_delta") => {
                                    if let Some(text) =
                                        delta.get("thinking").and_then(Value::as_str)
                                    {
                                        self.thinking(text);
                                    }
                                }
                                Some("text_delta") => {
                                    if let Some(text) = delta.get("text").and_then(Value::as_str) {
                                        self.delta(text);
                                    }
                                }
                                _ => {}
                            }
                        }
                    }
                    "error" => return Err(Self::error_message(&value, "模型返回错误")),
                    _ => {}
                }
            }
        }

        Ok(())
    }

    pub fn apply_full(&mut self, value: &Value) {
        match self.protocol {
            ApiProtocol::OpenAiChatCompletions => {
                if let Some(usage) = value.get("usage").filter(|item| !item.is_null()) {
                    self.apply_chat_usage(usage);
                }

                let message = value
                    .get("choices")
                    .and_then(Value::as_array)
                    .and_then(|items| items.first())
                    .and_then(|choice| choice.get("message"));
                self.handle_chat_delta(message);
            }
            ApiProtocol::OpenAiResponse => {
                if let Some(usage) = value.get("usage").filter(|item| !item.is_null()) {
                    self.apply_responses_usage(usage);
                }

                let output = value.get("output").and_then(Value::as_array);

                for item in output.into_iter().flatten() {
                    let content = item.get("content").and_then(Value::as_array);

                    for part in content.into_iter().flatten() {
                        if item.get("type").and_then(Value::as_str) == Some("reasoning") {
                            if let Some(text) = part.get("text").and_then(Value::as_str) {
                                self.thinking(text);
                            }
                        } else if matches!(
                            part.get("type").and_then(Value::as_str),
                            Some("output_text") | Some("text")
                        ) {
                            if let Some(text) = part.get("text").and_then(Value::as_str) {
                                self.delta(text);
                            }
                        }
                    }
                }
            }
            ApiProtocol::AnthropicMessages => {
                if let Some(usage) = value.get("usage").filter(|item| !item.is_null()) {
                    self.apply_anthropic_usage(usage);
                }

                let content = value.get("content").and_then(Value::as_array);

                for part in content.into_iter().flatten() {
                    match part.get("type").and_then(Value::as_str) {
                        Some("thinking") => {
                            if let Some(text) = part.get("thinking").and_then(Value::as_str) {
                                self.thinking(text);
                            }
                        }
                        Some("text") => {
                            if let Some(text) = part.get("text").and_then(Value::as_str) {
                                self.delta(text);
                            }
                        }
                        _ => {}
                    }
                }
            }
        }
    }
}
