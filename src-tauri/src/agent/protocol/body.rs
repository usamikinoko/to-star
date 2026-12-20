use crate::agent::memory::ChatMessage;
use crate::agent::models::RequestLimits;
use crate::agent::tools::ToolDef;
use crate::providers::capabilities::thinking_levels_for_model;
use crate::storage::models::{ApiProtocol, ModelConfig, ProviderConfig};
use serde_json::{Value, json};

fn chat_tools(tools: &[ToolDef]) -> Vec<Value> {
    tools
        .iter()
        .map(|item| {
            json!({
                "type": "function",
                "function": {
                    "name": item.name,
                    "description": item.description,
                    "parameters": item.parameters
                }
            })
        })
        .collect()
}

fn response_tools(tools: &[ToolDef]) -> Vec<Value> {
    tools
        .iter()
        .map(|item| {
            json!({
                "type": "function",
                "name": item.name,
                "description": item.description,
                "parameters": item.parameters
            })
        })
        .collect()
}

fn anthropic_tools(tools: &[ToolDef], prompt_cache: bool) -> Vec<Value> {
    let mut items: Vec<Value> = tools
        .iter()
        .map(|item| {
            json!({
                "name": item.name,
                "description": item.description,
                "input_schema": item.parameters
            })
        })
        .collect();

    if prompt_cache {
        if let Some(last) = items.last_mut() {
            last["cache_control"] = json!({ "type": "ephemeral" });
        }
    }

    items
}

fn chat_messages(messages: &[ChatMessage]) -> Vec<Value> {
    messages
        .iter()
        .map(|message| {
            let mut item = json!({ "role": message.role, "content": message.content });

            if let Some(call_id) = message.tool_call_id.as_deref() {
                item["tool_call_id"] = json!(call_id);
            }

            if !message.tool_calls.is_empty() {
                let calls: Vec<Value> = message
                    .tool_calls
                    .iter()
                    .map(|call| {
                        json!({
                            "id": call.id,
                            "type": "function",
                            "function": { "name": call.name, "arguments": call.arguments }
                        })
                    })
                    .collect();
                item["tool_calls"] = json!(calls);
            }

            item
        })
        .collect()
}

fn response_input(messages: &[ChatMessage]) -> Vec<Value> {
    let mut items = Vec::new();

    for message in messages {
        if message.role == "tool" {
            items.push(json!({
                "type": "function_call_output",
                "call_id": message.tool_call_id.clone().unwrap_or_default(),
                "output": message.content
            }));
            continue;
        }

        if !message.tool_calls.is_empty() {
            if !message.content.trim().is_empty() {
                items.push(json!({ "role": "assistant", "content": message.content }));
            }

            for call in &message.tool_calls {
                items.push(json!({
                    "type": "function_call",
                    "call_id": call.id,
                    "name": call.name,
                    "arguments": call.arguments
                }));
            }

            continue;
        }

        items.push(json!({ "role": message.role, "content": message.content }));
    }

    items
}

fn anthropic_messages(messages: &[ChatMessage]) -> Vec<Value> {
    let mut items: Vec<Value> = Vec::new();

    for message in messages {
        if message.role == "tool" {
            let result = json!({
                "type": "tool_result",
                "tool_use_id": message.tool_call_id.clone().unwrap_or_default(),
                "content": message.content
            });
            let merge = items
                .last()
                .and_then(|item| item.get("role"))
                .and_then(Value::as_str)
                == Some("user")
                && items
                    .last()
                    .and_then(|item| item.get("content"))
                    .map(Value::is_array)
                    .unwrap_or(false);

            if merge {
                if let Some(last) = items.last_mut() {
                    if let Some(content) = last.get_mut("content").and_then(Value::as_array_mut) {
                        content.push(result);
                    }
                }
            } else {
                items.push(json!({ "role": "user", "content": [result] }));
            }

            continue;
        }

        if !message.tool_calls.is_empty() {
            let mut blocks = Vec::new();

            if !message.content.trim().is_empty() {
                blocks.push(json!({ "type": "text", "text": message.content }));
            }

            for call in &message.tool_calls {
                let input = serde_json::from_str::<Value>(&call.arguments)
                    .ok()
                    .filter(Value::is_object)
                    .unwrap_or_else(|| json!({}));
                blocks.push(json!({
                    "type": "tool_use",
                    "id": call.id,
                    "name": call.name,
                    "input": input
                }));
            }

            items.push(json!({ "role": "assistant", "content": blocks }));
            continue;
        }

        items.push(json!({ "role": message.role, "content": message.content }));
    }

    items
}

pub fn build_body(
    provider: &ProviderConfig,
    model: &ModelConfig,
    thinking_level: &str,
    messages: &[ChatMessage],
    tools: &[ToolDef],
    system_prompt: &str,
    limits: &RequestLimits,
    cache_key: &str,
) -> Value {
    let levels = thinking_levels_for_model(provider.protocol, &model.id);
    let supports_thinking = thinking_level != "Default" && levels.len() > 1;
    let level = thinking_level.to_lowercase();
    let max_output = limits.max_output_tokens;

    match provider.protocol {
        ApiProtocol::OpenAiChatCompletions => {
            let mut items = vec![json!({ "role": "system", "content": system_prompt })];
            items.extend(chat_messages(messages));
            let mut body = json!({
                "model": model.id,
                "messages": items,
                "tools": chat_tools(tools),
                "stream": true,
                "stream_options": { "include_usage": true }
            });

            if max_output > 0 {
                body["max_tokens"] = json!(max_output);
            }

            if supports_thinking {
                body["reasoning_effort"] = json!(level);
            }

            body
        }
        ApiProtocol::OpenAiResponse => {
            let mut body = json!({
                "model": model.id,
                "instructions": system_prompt,
                "input": response_input(messages),
                "tools": response_tools(tools),
                "stream": true
            });

            if max_output > 0 {
                body["max_output_tokens"] = json!(max_output);
            }

            if limits.prompt_cache && !cache_key.is_empty() {
                body["prompt_cache_key"] = json!(cache_key);
            }

            if supports_thinking {
                body["reasoning"] = json!({ "effort": level, "summary": "auto" });
            }

            body
        }
        ApiProtocol::AnthropicMessages => {
            let model_default = if model.max_output_tokens > 0 {
                model.max_output_tokens
            } else {
                4096
            };
            let max_tokens = if max_output > 0 {
                max_output
            } else {
                model_default
            }
            .max(64);
            let system = if limits.prompt_cache {
                json!([{
                    "type": "text",
                    "text": system_prompt,
                    "cache_control": { "type": "ephemeral" }
                }])
            } else {
                json!(system_prompt)
            };
            let mut body = json!({
                "model": model.id,
                "system": system,
                "messages": anthropic_messages(messages),
                "tools": anthropic_tools(tools, limits.prompt_cache),
                "stream": true,
                "max_tokens": max_tokens
            });

            if supports_thinking && max_tokens > 1024 {
                let requested = match level.as_str() {
                    "high" => 8192,
                    "medium" => 4096,
                    _ => 1024,
                };
                let budget = requested.min(max_tokens - 1).max(1024);
                body["thinking"] = json!({ "type": "enabled", "budget_tokens": budget });
            }

            body
        }
    }
}
