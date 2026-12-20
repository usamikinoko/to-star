use super::body::build_body;
use crate::agent::memory::ChatMessage;
use crate::agent::models::RequestLimits;
use crate::agent::retry::{RequestFailure, is_retryable_status, parse_retry_after};
use crate::agent::tools::ToolDef;
use crate::providers::validation::validate_base_url;
use crate::storage::models::{ApiProtocol, ModelConfig, ProviderConfig};
use reqwest::{Client, RequestBuilder, Response};
use serde_json::Value;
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
    limits: &RequestLimits,
    cache_key: &str,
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
        limits,
        cache_key,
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
