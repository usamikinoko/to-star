use crate::agent::retry::{
    MAX_RETRIES, backoff_delay, is_retryable_status, parse_retry_after, wait_or_stop,
};
use serde_json::{Value, json};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;
use tokio::sync::watch;

const OUTPUT_LIMIT: usize = 12_000;
const SNIPPET_LIMIT: usize = 420;
const DEFAULT_PROXY_URL: &str = "http://127.0.0.1:7897";

#[derive(Default)]
pub struct WebSearchState {
    prefer_proxy: AtomicBool,
    disabled: AtomicBool,
}

impl WebSearchState {
    pub fn prefer_proxy(&self) -> bool {
        self.prefer_proxy.load(Ordering::Relaxed)
    }

    pub fn mark_prefer_proxy(&self) {
        self.prefer_proxy.store(true, Ordering::Relaxed);
    }

    pub fn disabled(&self) -> bool {
        self.disabled.load(Ordering::Relaxed)
    }

    pub fn disable(&self) {
        self.disabled.store(true, Ordering::Relaxed);
    }
}

fn proxy_url() -> String {
    std::env::var("TAVILY_PROXY_URL")
        .ok()
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
        .unwrap_or_else(|| DEFAULT_PROXY_URL.to_string())
}

fn text<'a>(value: &'a Value, key: &str) -> &'a str {
    value.get(key).and_then(Value::as_str).unwrap_or("").trim()
}

fn clip(text: &str, limit: usize) -> String {
    if text.chars().count() <= limit {
        return text.to_string();
    }

    let mut value: String = text.chars().take(limit).collect();
    value.push_str("…（内容过长，已截断）");
    value
}

fn error_message(raw: &str, status: reqwest::StatusCode) -> String {
    let parsed = serde_json::from_str::<Value>(raw).ok();
    let detail = parsed
        .as_ref()
        .and_then(|value| value.pointer("/detail/error"))
        .and_then(Value::as_str)
        .or_else(|| {
            parsed
                .as_ref()
                .and_then(|value| value.get("detail"))
                .and_then(Value::as_str)
        })
        .or_else(|| {
            parsed
                .as_ref()
                .and_then(|value| value.get("error"))
                .and_then(Value::as_str)
        })
        .or_else(|| {
            parsed
                .as_ref()
                .and_then(|value| value.get("message"))
                .and_then(Value::as_str)
        })
        .map(str::to_string)
        .unwrap_or_else(|| raw.trim().chars().take(300).collect());

    if detail.is_empty() {
        format!("Tavily 请求失败（{}）", status.as_u16())
    } else {
        format!("Tavily 请求失败（{}）：{}", status.as_u16(), detail)
    }
}

fn build_client(proxy: Option<&str>) -> Result<reqwest::Client, String> {
    let builder = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(8))
        .timeout(Duration::from_secs(40));

    let builder = match proxy {
        Some(url) => {
            let configured = reqwest::Proxy::all(url)
                .map_err(|error| format!("本地代理配置无效（{url}）：{error}"))?;
            builder.proxy(configured)
        }
        None => builder.no_proxy(),
    };

    builder
        .build()
        .map_err(|error| format!("网络客户端初始化失败：{error}"))
}

fn format_results(payload: &Value, query: &str, max_results: usize) -> String {
    let results = payload
        .get("results")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();

    if results.is_empty() {
        return format!("查询：{query}\n未找到相关网页结果。");
    }

    let mut parts = vec![format!("查询：{query}")];

    if let Some(answer) = payload.get("answer").and_then(Value::as_str) {
        if !answer.trim().is_empty() {
            parts.push(format!("摘要：{}", answer.trim()));
        }
    }

    for (index, item) in results.iter().take(max_results).enumerate() {
        let title = text(item, "title");
        let url = text(item, "url");
        let content = text(item, "content");
        let snippet = clip(content, SNIPPET_LIMIT);
        parts.push(format!(
            "{}. {}\n{}\n{}",
            index + 1,
            if title.is_empty() {
                "未命名结果"
            } else {
                title
            },
            url,
            snippet
        ));
    }

    clip(&parts.join("\n\n"), OUTPUT_LIMIT)
}

async fn wait_retry(
    stop: &mut watch::Receiver<bool>,
    retries: u32,
    retry_after: Option<Duration>,
) -> bool {
    !wait_or_stop(stop, backoff_delay(retries, retry_after)).await
}

pub async fn search(
    args: &Value,
    stop: &mut watch::Receiver<bool>,
    state: &WebSearchState,
) -> Result<String, String> {
    if state.disabled() {
        return Err("网页搜索工具已在当前对话中停用（直连与本地代理均不可用）".to_string());
    }

    let query = text(args, "query");

    if query.is_empty() {
        return Err("缺少参数：query".to_string());
    }

    let api_key = std::env::var("TAVILY_API_KEY")
        .map_err(|_| "未配置 TAVILY_API_KEY 环境变量".to_string())?
        .trim()
        .to_string();

    if api_key.is_empty() {
        return Err("未配置 TAVILY_API_KEY 环境变量".to_string());
    }

    let max_results = args
        .get("max_results")
        .and_then(Value::as_u64)
        .map(|value| value.clamp(1, 10) as usize)
        .unwrap_or(5);
    let depth = match text(args, "search_depth") {
        "advanced" => "advanced",
        _ => "basic",
    };
    let direct = build_client(None)?;
    let proxy = build_client(Some(&proxy_url()))?;
    let body = json!({
        "api_key": api_key,
        "query": query,
        "topic": "general",
        "search_depth": depth,
        "max_results": max_results,
        "include_answer": false,
        "include_raw_content": false
    });
    let mut retries = 0u32;

    loop {
        if *stop.borrow() {
            return Err("网页搜索已停止".to_string());
        }

        if state.disabled() {
            return Err("网页搜索工具已在当前对话中停用（直连与本地代理均不可用）".to_string());
        }

        let use_proxy = state.prefer_proxy();
        let client = if use_proxy { &proxy } else { &direct };
        let response = match client
            .post("https://api.tavily.com/search")
            .json(&body)
            .send()
            .await
        {
            Ok(response) => response,
            Err(error) => {
                let message = if error.is_timeout() {
                    format!("Tavily 请求超时：{error}")
                } else {
                    format!("Tavily 请求失败：{error}")
                };

                if !use_proxy {
                    state.mark_prefer_proxy();
                    retries = 0;
                    continue;
                }

                state.disable();
                return Err(format!(
                    "{message}（本地 {} 代理无法访问，本次对话已停用网页搜索）",
                    proxy_url()
                ));
            }
        };
        let status = response.status();
        let retry_after = parse_retry_after(response.headers());
        let raw = match response.text().await {
            Ok(raw) => raw,
            Err(error) => {
                let message = format!("读取 Tavily 响应失败：{error}");

                if !use_proxy {
                    state.mark_prefer_proxy();
                    retries = 0;
                    continue;
                }

                state.disable();
                return Err(format!(
                    "{message}（本地 {} 代理无法访问，本次对话已停用网页搜索）",
                    proxy_url()
                ));
            }
        };

        if !status.is_success() {
            let message = error_message(&raw, status);

            if is_retryable_status(status.as_u16()) {
                if retries < MAX_RETRIES {
                    let ok = wait_retry(stop, retries, retry_after).await;
                    retries += 1;

                    if !ok {
                        return Err("网页搜索已停止".to_string());
                    }

                    continue;
                }

                if !use_proxy {
                    state.mark_prefer_proxy();
                    retries = 0;
                    continue;
                }

                state.disable();
                return Err(format!(
                    "{message}（本地 {} 代理仍无法访问，本次对话已停用网页搜索）",
                    proxy_url()
                ));
            }

            if use_proxy {
                state.disable();
                return Err(format!(
                    "{message}（本地 {} 代理请求失败，本次对话已停用网页搜索）",
                    proxy_url()
                ));
            }

            return Err(message);
        }

        let payload: Value = match serde_json::from_str(&raw) {
            Ok(value) => value,
            Err(error) => {
                let message = format!("解析 Tavily 响应失败：{error}");

                if retries < MAX_RETRIES {
                    let ok = wait_retry(stop, retries, None).await;
                    retries += 1;

                    if !ok {
                        return Err("网页搜索已停止".to_string());
                    }

                    continue;
                }

                if !use_proxy {
                    state.mark_prefer_proxy();
                    retries = 0;
                    continue;
                }

                state.disable();
                return Err(format!(
                    "{message}（本地 {} 代理仍无法访问，本次对话已停用网页搜索）",
                    proxy_url()
                ));
            }
        };

        return Ok(format_results(&payload, query, max_results));
    }
}
