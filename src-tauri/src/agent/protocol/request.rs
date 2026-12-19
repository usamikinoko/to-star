use crate::agent::memory::ChatMessage;
use crate::agent::retry::{RequestFailure, is_retryable_status, parse_retry_after};
use crate::agent::tools::ToolDef;
use crate::providers::capabilities::thinking_levels_for_model;
use crate::providers::validation::validate_base_url;
use crate::storage::models::{ApiProtocol, ModelConfig, ProviderConfig};
use reqwest::{Client, RequestBuilder, Response};
use serde_json::{Value, json};
use std::time::Duration;

fn build_client() -> Result<Client, String> {
    Client::builder()
        .connect_timeout(Duration::from_secs(25))
        .timeout(Duration::from_secs(600))
        .build()
        .map_err(|error| format!("网络客户端初始化失败：{error}"))
}

fn endpoint(base_url: &str, path: &str) -> Result<String, String> {
    let base = validate_base_url(base_url)?;
    Ok(format!("{base}/{path}"))
}

fn apply_auth(request: RequestBuilder, protocol: ApiProtocol, api_key: &str) -> RequestBuilder {
    let key = api_key.trim();

    if protocol == ApiProtocol::AnthropicMessages {
        let request = request.header("anthropic-version", "2023-06-01");

        if key.is_empty() {
            request
        } else {
            request.header("x-api-key", key)
        }
    } else if key.is_empty() {
        request
    } else {
        request.bearer_auth(key)
    }
}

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

fn anthropic_tools(tools: &[ToolDef]) -> Vec<Value> {
    tools
        .iter()
        .map(|item| {
            json!({
                "name": item.name,
                "description": item.description,
                "input_schema": item.parameters
            })
        })
        .collect()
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

fn build_body(
    provider: &ProviderConfig,
    model: &ModelConfig,
    thinking_level: &str,
    messages: &[ChatMessage],
    tools: &[ToolDef],
    system_prompt: &str,
) -> Value {
    let levels = thinking_levels_for_model(provider.protocol, &model.id);
    let supports_thinking = thinking_level != "Default" && levels.len() > 1;
    let level = thinking_level.to_lowercase();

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

            if supports_thinking {
                body["reasoning"] = json!({ "effort": level, "summary": "auto" });
            }

            body
        }
        ApiProtocol::AnthropicMessages => {
            let max_tokens = if model.max_output_tokens > 0 {
                model.max_output_tokens
            } else {
                4096
            };
            let mut body = json!({
                "model": model.id,
                "system": system_prompt,
                "messages": anthropic_messages(messages),
                "tools": anthropic_tools(tools),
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

pub async fn read_error(response: Response) -> String {
    let status = response.status();
    let text = response.text().await.unwrap_or_default();
    let parsed = serde_json::from_str::<Value>(&text).ok();
    let message = parsed
        .as_ref()
        .and_then(|value| value.pointer("/error/message"))
        .and_then(Value::as_str)
        .or_else(|| {
            parsed
                .as_ref()
                .and_then(|value| value.get("message"))
                .and_then(Value::as_str)
        })
        .map(str::to_string)
        .unwrap_or_else(|| {
            let trimmed = text.trim();

            if trimmed.is_empty() {
                status.canonical_reason().unwrap_or("请求失败").to_string()
            } else {
                trimmed.chars().take(300).collect()
            }
        });

    format!("请求失败（{}）：{}", status.as_u16(), message)
}

pub async fn send_chat(
    provider: &ProviderConfig,
    model: &ModelConfig,
    thinking_level: &str,
    messages: &[ChatMessage],
    tools: &[ToolDef],
    system_prompt: &str,
) -> Result<Response, RequestFailure> {
    let path = match provider.protocol {
        ApiProtocol::OpenAiChatCompletions => "chat/completions",
        ApiProtocol::OpenAiResponse => "responses",
        ApiProtocol::AnthropicMessages => "messages",
    };
    let url = endpoint(&provider.base_url, path).map_err(RequestFailure::permanent)?;
    let client = build_client().map_err(RequestFailure::permanent)?;
    let body = build_body(
        provider,
        model,
        thinking_level,
        messages,
        tools,
        system_prompt,
    );
    let request = apply_auth(
        client.post(url).json(&body),
        provider.protocol,
        &provider.api_key,
    );
    let response = request.send().await.map_err(|error| {
        let message = if error.is_timeout() {
            format!("请求超时：{error}")
        } else {
            format!("请求失败：{error}")
        };
        RequestFailure::transient(message)
    })?;
    let status = response.status();

    if !status.is_success() {
        let retry_after = parse_retry_after(response.headers());
        let message = read_error(response).await;
        return Err(RequestFailure {
            message,
            retryable: is_retryable_status(status.as_u16()),
            retry_after,
        });
    }

    Ok(response)
}
