use super::validation::validate_base_url;
use crate::storage::models::{
    ApiProtocol, FetchModelsInput, RemoteModel, TestModelInput, TestModelResult,
};
use reqwest::{Client, RequestBuilder};
use serde_json::{Value, json};
use std::collections::HashSet;
use std::time::{Duration, Instant};

fn build_client() -> Result<Client, String> {
    Client::builder()
        .timeout(Duration::from_secs(25))
        .build()
        .map_err(|error| format!("网络客户端初始化失败：{error}"))
}

fn endpoint(base_url: &str, path: &str) -> Result<String, String> {
    let base = validate_base_url(base_url)?;
    Ok(format!("{base}/{path}"))
}

fn with_openai_auth(request: RequestBuilder, api_key: &str) -> RequestBuilder {
    let key = api_key.trim();

    if key.is_empty() {
        request
    } else {
        request.bearer_auth(key)
    }
}

fn with_anthropic_headers(request: RequestBuilder, api_key: &str) -> RequestBuilder {
    let request = request.header("anthropic-version", "2023-06-01");
    let key = api_key.trim();

    if key.is_empty() {
        request
    } else {
        request.header("x-api-key", key)
    }
}

async fn read_error(response: reqwest::Response) -> String {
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

fn parse_models(value: Value) -> Result<Vec<RemoteModel>, String> {
    let items = value
        .as_array()
        .cloned()
        .or_else(|| value.get("data").and_then(Value::as_array).cloned())
        .or_else(|| value.get("models").and_then(Value::as_array).cloned())
        .ok_or_else(|| "模型列表格式无效".to_string())?;

    let mut seen = HashSet::new();
    let mut models = Vec::new();

    for item in items {
        let (id, display_name) = if let Some(id) = item.as_str() {
            (id.trim().to_string(), id.trim().to_string())
        } else {
            let id = item
                .get("id")
                .or_else(|| item.get("name"))
                .and_then(Value::as_str)
                .unwrap_or("")
                .trim()
                .to_string();
            let display_name = item
                .get("display_name")
                .or_else(|| item.get("displayName"))
                .or_else(|| item.get("name"))
                .and_then(Value::as_str)
                .map(str::trim)
                .filter(|value| !value.is_empty())
                .unwrap_or(&id)
                .to_string();
            (id, display_name)
        };

        if id.is_empty() || !seen.insert(id.clone()) {
            continue;
        }

        models.push(RemoteModel { id, display_name });
    }

    models.sort_by_key(|model| model.id.to_lowercase());
    Ok(models)
}

pub async fn fetch_models(input: FetchModelsInput) -> Result<Vec<RemoteModel>, String> {
    let client = build_client()?;
    let url = endpoint(&input.base_url, "models")?;
    let request = client.get(url);
    let request = match input.protocol {
        ApiProtocol::AnthropicMessages => with_anthropic_headers(request, &input.api_key),
        _ => with_openai_auth(request, &input.api_key),
    };
    let response = request
        .send()
        .await
        .map_err(|error| format!("获取模型失败：{error}"))?;

    if !response.status().is_success() {
        return Err(read_error(response).await);
    }

    let value = response
        .json::<Value>()
        .await
        .map_err(|error| format!("模型列表解析失败：{error}"))?;

    parse_models(value)
}

pub async fn test_model(input: TestModelInput) -> Result<TestModelResult, String> {
    let model_id = input.model_id.trim().to_string();

    if model_id.is_empty() {
        return Err("模型 ID 不能为空".to_string());
    }

    let client = build_client()?;
    let started = Instant::now();
    let (url, body) = match input.protocol {
        ApiProtocol::OpenAiChatCompletions => (
            endpoint(&input.base_url, "chat/completions")?,
            json!({
                "model": model_id,
                "messages": [{ "role": "user", "content": "ping" }],
                "max_tokens": 1,
                "stream": false
            }),
        ),
        ApiProtocol::OpenAiResponse => (
            endpoint(&input.base_url, "responses")?,
            json!({
                "model": model_id,
                "input": "ping",
                "max_output_tokens": 16
            }),
        ),
        ApiProtocol::AnthropicMessages => (
            endpoint(&input.base_url, "messages")?,
            json!({
                "model": model_id,
                "max_tokens": 1,
                "messages": [{ "role": "user", "content": "ping" }]
            }),
        ),
    };
    let request = client.post(url).json(&body);
    let request = match input.protocol {
        ApiProtocol::AnthropicMessages => with_anthropic_headers(request, &input.api_key),
        _ => with_openai_auth(request, &input.api_key),
    };
    let response = request
        .send()
        .await
        .map_err(|error| format!("模型测试失败：{error}"))?;

    if !response.status().is_success() {
        return Err(read_error(response).await);
    }

    Ok(TestModelResult {
        model_id,
        latency_ms: started.elapsed().as_millis().min(u64::MAX as u128) as u64,
    })
}
