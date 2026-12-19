use crate::agent::memory::ChatMessage;
use crate::agent::system::SYSTEM_PROMPT;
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

fn chat_messages(messages: &[ChatMessage]) -> Vec<Value> {
    messages
        .iter()
        .map(|message| json!({ "role": message.role, "content": message.content }))
        .collect()
}

fn build_body(
    provider: &ProviderConfig,
    model: &ModelConfig,
    thinking_level: &str,
    messages: &[ChatMessage],
) -> Value {
    let levels = thinking_levels_for_model(provider.protocol, &model.id);
    let supports_thinking = thinking_level != "Default" && levels.len() > 1;
    let level = thinking_level.to_lowercase();

    match provider.protocol {
        ApiProtocol::OpenAiChatCompletions => {
            let mut items = vec![json!({ "role": "system", "content": SYSTEM_PROMPT })];
            items.extend(chat_messages(messages));
            let mut body = json!({
                "model": model.id,
                "messages": items,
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
                "instructions": SYSTEM_PROMPT,
                "input": chat_messages(messages),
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
                "system": SYSTEM_PROMPT,
                "messages": chat_messages(messages),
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
) -> Result<Response, String> {
    let path = match provider.protocol {
        ApiProtocol::OpenAiChatCompletions => "chat/completions",
        ApiProtocol::OpenAiResponse => "responses",
        ApiProtocol::AnthropicMessages => "messages",
    };
    let url = endpoint(&provider.base_url, path)?;
    let client = build_client()?;
    let body = build_body(provider, model, thinking_level, messages);
    let request = apply_auth(
        client.post(url).json(&body),
        provider.protocol,
        &provider.api_key,
    );
    let response = request
        .send()
        .await
        .map_err(|error| format!("请求失败：{error}"))?;

    if !response.status().is_success() {
        return Err(read_error(response).await);
    }

    Ok(response)
}
