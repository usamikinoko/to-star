use super::parser::Parser;
use super::request;
use super::sse::{dispatch, feed_lines, process_line};
use crate::agent::memory::ChatMessage;
use crate::agent::models::{AgentSegment, AgentStreamEvent, RequestLimits, ToolCall};
use crate::agent::recorder::{Recorder, now_ms};
use crate::agent::retry::{
    MAX_RETRIES, backoff_delay, is_retryable_message, short_error, wait_or_stop,
};
use crate::agent::tools::ToolDef;
use crate::storage::models::{ModelConfig, ProviderConfig};
use futures_util::StreamExt;
use futures_util::future::{Either, select};
use serde_json::Value;
use std::collections::HashSet;
use std::pin::pin;
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use tokio::sync::watch;

pub struct StreamOutcome {
    pub stopped: bool,
    pub error: Option<String>,
    pub tool_calls: Vec<ToolCall>,
}

struct AttemptOutcome {
    outcome: StreamOutcome,
    retryable: bool,
    retry_after: Option<Duration>,
}

fn failure(message: String, retryable: bool) -> AttemptOutcome {
    AttemptOutcome {
        outcome: StreamOutcome {
            stopped: false,
            error: Some(message),
            tool_calls: Vec::new(),
        },
        retryable,
        retry_after: None,
    }
}

fn emit_event(
    app: &AppHandle,
    session_id: &str,
    kind: &str,
    text: &str,
    segment: Option<AgentSegment>,
    segment_count: Option<usize>,
    remove_steps: Option<Vec<String>>,
) {
    let payload = AgentStreamEvent {
        kind: kind.to_string(),
        session_id: session_id.to_string(),
        text: text.to_string(),
        step: None,
        segment,
        segment_count,
        remove_steps,
    };
    let _ = app.emit("agent-event", payload);
}

fn emit_rollback(
    app: &AppHandle,
    session_id: &str,
    checkpoint: &Recorder,
    failed: &Recorder,
    sub_agent: bool,
) {
    if sub_agent {
        let previous: HashSet<String> = checkpoint.step_ids().into_iter().collect();
        let removed: Vec<String> = failed
            .step_ids()
            .into_iter()
            .filter(|id| !previous.contains(id))
            .collect();

        if removed.is_empty() {
            return;
        }

        emit_event(app, session_id, "rollback", "", None, None, Some(removed));
        return;
    }

    emit_event(
        app,
        session_id,
        "rollback",
        "",
        checkpoint.last_segment(),
        Some(checkpoint.segment_count()),
        None,
    );
}

fn emit_retry(app: &AppHandle, session_id: &str, retry: u32, error: &str) {
    let message = format!(
        "请求失败，第 {}/{} 次重试：{}",
        retry,
        MAX_RETRIES,
        short_error(error, 140)
    );
    emit_event(app, session_id, "retry", &message, None, None, None);
}

async fn attempt_stream(
    app: &AppHandle,
    session_id: &str,
    provider: &ProviderConfig,
    model: &ModelConfig,
    thinking_level: &str,
    messages: &[ChatMessage],
    mut stop: watch::Receiver<bool>,
    recorder: &mut Recorder,
    tools: &[ToolDef],
    system_prompt: &str,
    limits: &RequestLimits,
) -> AttemptOutcome {
    let response = match request::send_chat(
        provider,
        model,
        thinking_level,
        messages,
        tools,
        system_prompt,
        limits,
        session_id,
    )
    .await
    {
        Ok(response) => response,
        Err(error) => {
            return AttemptOutcome {
                outcome: StreamOutcome {
                    stopped: false,
                    error: Some(error.message),
                    tool_calls: Vec::new(),
                },
                retryable: error.retryable,
                retry_after: error.retry_after,
            };
        }
    };
    let is_sse = response
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .map(|value| value.to_ascii_lowercase().contains("text/event-stream"))
        .unwrap_or(false);
    let before_progress = recorder.progress();
    let mut parser = Parser::new(app, session_id, provider.protocol, recorder);

    if !is_sse {
        let raw = match response.text().await {
            Ok(raw) => raw,
            Err(error) => {
                return failure(format!("读取响应失败：{error}"), true);
            }
        };

        return match serde_json::from_str::<Value>(&raw) {
            Ok(value) => {
                if let Some(error) = value.get("error").filter(|item| !item.is_null()) {
                    let message = error
                        .get("message")
                        .and_then(Value::as_str)
                        .unwrap_or("模型返回错误")
                        .to_string();
                    let retryable = is_retryable_message(&message);
                    return failure(message, retryable);
                }

                parser.apply_full(&value);
                let tool_calls = parser.take_tool_calls();

                if tool_calls.is_empty() && parser.recorder_progress() == before_progress {
                    return failure("模型返回空响应或连接提前关闭".to_string(), true);
                }

                AttemptOutcome {
                    outcome: StreamOutcome {
                        stopped: false,
                        error: None,
                        tool_calls,
                    },
                    retryable: false,
                    retry_after: None,
                }
            }
            Err(error) => failure(format!("响应解析失败：{error}"), true),
        };
    }

    let mut stream = response.bytes_stream();
    let mut buffer: Vec<u8> = Vec::new();
    let mut event_name = String::new();
    let mut data_lines: Vec<String> = Vec::new();
    let mut stopped = false;
    let mut error: Option<String> = None;
    let mut retryable = false;

    loop {
        if *stop.borrow() {
            stopped = true;
            break;
        }

        let chunk = {
            let chunk_fut = pin!(stream.next());
            let stop_fut = pin!(stop.changed());
            match select(chunk_fut, stop_fut).await {
                Either::Left((chunk, _)) => Ok(chunk),
                Either::Right((_, _)) => Err(()),
            }
        };

        match chunk {
            Err(()) => {
                if *stop.borrow() {
                    stopped = true;
                    break;
                }
            }
            Ok(None) => break,
            Ok(Some(Err(stream_error))) => {
                if *stop.borrow() {
                    stopped = true;
                } else {
                    error = Some(format!("流式响应中断：{stream_error}"));
                    retryable = true;
                }

                break;
            }
            Ok(Some(Ok(bytes))) => {
                buffer.extend_from_slice(&bytes);

                if let Err(message) =
                    feed_lines(&mut buffer, &mut event_name, &mut data_lines, &mut parser)
                {
                    retryable = is_retryable_message(&message);
                    error = Some(message);
                    break;
                }
            }
        }
    }

    if error.is_none() && !stopped {
        if !buffer.is_empty() {
            let mut line_bytes = std::mem::take(&mut buffer);

            if line_bytes.last() == Some(&b'\r') {
                line_bytes.pop();
            }

            let line = String::from_utf8_lossy(&line_bytes);

            if let Err(message) = process_line(&line, &mut event_name, &mut data_lines, &mut parser)
            {
                retryable = is_retryable_message(&message);
                error = Some(message);
            }
        }

        if error.is_none() {
            if let Err(message) = dispatch(&mut event_name, &mut data_lines, &mut parser) {
                retryable = is_retryable_message(&message);
                error = Some(message);
            }
        }
    }

    let tool_calls = if stopped || error.is_some() {
        Vec::new()
    } else {
        parser.take_tool_calls()
    };

    if error.is_none()
        && !stopped
        && tool_calls.is_empty()
        && parser.recorder_progress() == before_progress
    {
        error = Some("模型返回空响应或连接提前关闭".to_string());
        retryable = true;
    }

    AttemptOutcome {
        outcome: StreamOutcome {
            stopped,
            error,
            tool_calls,
        },
        retryable,
        retry_after: None,
    }
}

pub async fn stream_chat(
    app: &AppHandle,
    session_id: &str,
    provider: &ProviderConfig,
    model: &ModelConfig,
    thinking_level: &str,
    messages: &[ChatMessage],
    mut stop: watch::Receiver<bool>,
    recorder: &mut Recorder,
    tools: &[ToolDef],
    system_prompt: &str,
    limits: &RequestLimits,
) -> StreamOutcome {
    let sub_agent = recorder.is_sub_agent();
    let mut retries = 0u32;

    loop {
        let checkpoint = recorder.clone();
        let started_at = now_ms();
        let attempt = attempt_stream(
            app,
            session_id,
            provider,
            model,
            thinking_level,
            messages,
            stop.clone(),
            recorder,
            tools,
            system_prompt,
            limits,
        )
        .await;
        let status = if attempt.outcome.stopped {
            "aborted"
        } else if attempt.outcome.error.is_some() {
            "error"
        } else {
            "done"
        };
        recorder.record_call(
            "model",
            &format!("{} / {}", provider.name, model.display_name),
            status,
            started_at,
            now_ms().saturating_sub(started_at),
        );

        if attempt.outcome.stopped {
            return attempt.outcome;
        }

        let Some(error) = attempt.outcome.error.clone() else {
            return attempt.outcome;
        };

        if !attempt.retryable || retries >= MAX_RETRIES {
            let mut outcome = attempt.outcome;

            if attempt.retryable && retries >= MAX_RETRIES {
                if let Some(message) = outcome.error.as_mut() {
                    message.push_str(&format!("（已重试 {} 次）", MAX_RETRIES));
                }
            }

            return outcome;
        }

        let failed = recorder.clone();
        let delay = backoff_delay(retries, attempt.retry_after);
        let next_retry = retries + 1;
        *recorder = checkpoint.clone();
        emit_rollback(app, session_id, &checkpoint, &failed, sub_agent);
        emit_retry(app, session_id, next_retry, &error);

        if wait_or_stop(&mut stop, delay).await {
            return StreamOutcome {
                stopped: true,
                error: None,
                tool_calls: Vec::new(),
            };
        }

        retries = next_retry;
    }
}
