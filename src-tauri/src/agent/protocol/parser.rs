use crate::agent::models::{AgentStep, AgentStreamEvent, AgentUsage, ToolCall};
use crate::agent::recorder::Recorder;
use crate::storage::models::ApiProtocol;
use serde_json::Value;
use tauri::{AppHandle, Emitter};

mod anthropic;
mod chat;
mod responses;

struct ToolAccum {
    key: String,
    id: String,
    name: String,
    arguments: String,
}

pub struct Parser<'a> {
    app: &'a AppHandle,
    session_id: &'a str,
    protocol: ApiProtocol,
    recorder: &'a mut Recorder,
    tool_calls: Vec<ToolAccum>,
    sub_agent: bool,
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
        let sub_agent = recorder.is_sub_agent();
        Self {
            app,
            session_id,
            protocol,
            recorder,
            tool_calls: Vec::new(),
            sub_agent,
        }
    }

    fn emit_event(&self, kind: &str, text: &str, step: Option<AgentStep>) {
        let payload = AgentStreamEvent {
            kind: kind.to_string(),
            session_id: self.session_id.to_string(),
            text: text.to_string(),
            step,
            segment: None,
            segment_count: None,
            remove_steps: None,
        };
        let _ = self.app.emit("agent-event", payload);
    }

    fn emit(&self, kind: &str, text: &str) {
        self.emit_event(kind, text, None);
    }

    pub(super) fn emit_step(&self, kind: &str, step: AgentStep) {
        self.emit_event(kind, "", Some(step));
    }

    pub(super) fn recorder_progress(&self) -> usize {
        self.recorder.progress()
    }

    pub(super) fn thinking(&mut self, text: &str) {
        if text.is_empty() {
            return;
        }

        let before = self.recorder.segment_count();
        self.recorder.thinking(text);
        let new_segment = !self.sub_agent && self.recorder.segment_count() > before;

        if new_segment {
            self.emit("segment", "");
        }

        if self.sub_agent {
            if let Some(mut step) = self.recorder.current_think_step() {
                step.detail.clear();
                self.emit_event("think-delta", text, Some(step));
            }
        } else {
            self.emit("thinking", text);
        }
    }

    pub(super) fn delta(&mut self, text: &str) {
        if text.is_empty() {
            return;
        }

        let before = self.recorder.segment_count();
        let closed = self.recorder.delta(text);

        if !self.sub_agent && self.recorder.segment_count() > before {
            self.emit("segment", "");
        }

        if self.sub_agent {
            if let Some(step) = closed {
                self.emit_step("step", step);
            }
        } else {
            self.emit("delta", text);
        }
    }

    pub(super) fn merge_usage(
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

    pub(super) fn apply_chat_usage(&mut self, usage: &Value) {
        let prompt = number(usage.get("prompt_tokens"));
        let completion = number(usage.get("completion_tokens"));
        let cached = number(
            usage
                .get("prompt_tokens_details")
                .and_then(|details| details.get("cached_tokens")),
        )
        .max(number(usage.get("prompt_cache_hit_tokens")));
        let cache_miss = number(usage.get("prompt_cache_miss_tokens"));
        let reasoning = number(
            usage
                .get("completion_tokens_details")
                .and_then(|details| details.get("reasoning_tokens")),
        );
        let input = if cache_miss > 0 {
            cache_miss
        } else {
            prompt.saturating_sub(cached)
        };
        self.merge_usage(input, completion, cached, 0, reasoning);
    }

    pub(super) fn apply_responses_usage(&mut self, usage: &Value) {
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

    pub(super) fn apply_anthropic_usage(&mut self, usage: &Value) {
        self.merge_usage(
            number(usage.get("input_tokens")),
            number(usage.get("output_tokens")),
            number(usage.get("cache_read_input_tokens")),
            number(usage.get("cache_creation_input_tokens")),
            0,
        );
    }

    pub fn handle_payload(&mut self, event_name: &str, data: &str) -> Result<(), String> {
        if data.is_empty() || data == "[DONE]" {
            return Ok(());
        }

        let value = match serde_json::from_str::<Value>(data) {
            Ok(value) => value,
            Err(_) => return Ok(()),
        };
        let kind = value
            .get("type")
            .and_then(Value::as_str)
            .unwrap_or(event_name);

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
            ApiProtocol::OpenAiChatCompletions => chat::payload(self, &value),
            ApiProtocol::OpenAiResponse => responses::payload(self, &value, kind)?,
            ApiProtocol::AnthropicMessages => anthropic::payload(self, &value, kind)?,
        }

        Ok(())
    }

    pub fn apply_full(&mut self, value: &Value) {
        if value.get("error").filter(|item| !item.is_null()).is_some() {
            return;
        }

        match self.protocol {
            ApiProtocol::OpenAiChatCompletions => chat::full(self, value),
            ApiProtocol::OpenAiResponse => responses::full(self, value),
            ApiProtocol::AnthropicMessages => anthropic::full(self, value),
        }
    }

    pub(super) fn start_tool(&mut self, key: &str, id: Option<&str>, name: Option<&str>) {
        let index = match self.tool_calls.iter().position(|item| item.key == key) {
            Some(index) => index,
            None => {
                self.tool_calls.push(ToolAccum {
                    key: key.to_string(),
                    id: String::new(),
                    name: String::new(),
                    arguments: String::new(),
                });
                self.tool_calls.len() - 1
            }
        };
        let item = &mut self.tool_calls[index];

        if let Some(id) = id.filter(|value| !value.is_empty()) {
            item.id = id.to_string();
        }

        if let Some(name) = name.filter(|value| !value.is_empty()) {
            item.name = name.to_string();
        }
    }

    pub(super) fn append_tool_args(&mut self, key: &str, fragment: &str) {
        if fragment.is_empty() {
            return;
        }

        if !self.tool_calls.iter().any(|item| item.key == key) {
            self.start_tool(key, None, None);
        }

        if let Some(item) = self.tool_calls.iter_mut().find(|item| item.key == key) {
            item.arguments.push_str(fragment);
        }
    }

    pub(super) fn set_tool_args(&mut self, key: &str, arguments: &str) {
        if let Some(item) = self.tool_calls.iter_mut().find(|item| item.key == key) {
            if item.arguments.is_empty() {
                item.arguments = arguments.to_string();
            }
        }
    }

    pub fn take_tool_calls(&mut self) -> Vec<ToolCall> {
        self.tool_calls
            .drain(..)
            .enumerate()
            .filter(|(_, item)| !item.name.trim().is_empty())
            .map(|(index, item)| ToolCall {
                id: if item.id.is_empty() {
                    format!("call-{}", index + 1)
                } else {
                    item.id
                },
                name: item.name,
                arguments: if item.arguments.trim().is_empty() {
                    "{}".to_string()
                } else {
                    item.arguments
                },
            })
            .collect()
    }
}
