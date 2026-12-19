mod parser;
mod request;

use crate::agent::memory::ChatMessage;
use crate::agent::models::ToolCall;
use crate::agent::recorder::Recorder;
use crate::agent::tools::ToolDef;
use crate::storage::models::{ModelConfig, ProviderConfig};
use futures_util::StreamExt;
use futures_util::future::{Either, select};
use parser::Parser;
use serde_json::Value;
use std::pin::pin;
use tauri::AppHandle;
use tokio::sync::watch;

pub struct StreamOutcome {
    pub stopped: bool,
    pub error: Option<String>,
    pub tool_calls: Vec<ToolCall>,
}

fn dispatch(
    event_name: &mut String,
    data_lines: &mut Vec<String>,
    parser: &mut Parser<'_>,
) -> Result<(), String> {
    if data_lines.is_empty() {
        event_name.clear();
        return Ok(());
    }

    let data = data_lines.join("\n").trim().to_string();
    let name = std::mem::take(event_name);
    data_lines.clear();
    parser.handle_payload(&name, &data)
}

fn process_line(
    line: &str,
    event_name: &mut String,
    data_lines: &mut Vec<String>,
    parser: &mut Parser<'_>,
) -> Result<(), String> {
    if line.is_empty() {
        return dispatch(event_name, data_lines, parser);
    }

    if let Some(rest) = line.strip_prefix("event:") {
        *event_name = rest.trim().to_string();
    } else if let Some(rest) = line.strip_prefix("data:") {
        data_lines.push(rest.trim_start().to_string());
    }

    Ok(())
}

fn feed_lines(
    buffer: &mut Vec<u8>,
    event_name: &mut String,
    data_lines: &mut Vec<String>,
    parser: &mut Parser<'_>,
) -> Result<(), String> {
    while let Some(position) = buffer.iter().position(|byte| *byte == b'\n') {
        let mut line_bytes: Vec<u8> = buffer.drain(..=position).collect();
        line_bytes.pop();

        if line_bytes.last() == Some(&b'\r') {
            line_bytes.pop();
        }

        let line = String::from_utf8_lossy(&line_bytes);
        process_line(&line, event_name, data_lines, parser)?;
    }

    Ok(())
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
) -> StreamOutcome {
    let response = match request::send_chat(
        provider,
        model,
        thinking_level,
        messages,
        tools,
        system_prompt,
    )
    .await
    {
        Ok(response) => response,
        Err(error) => {
            return StreamOutcome {
                stopped: false,
                error: Some(error),
                tool_calls: Vec::new(),
            };
        }
    };
    let is_sse = response
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .map(|value| value.to_ascii_lowercase().contains("text/event-stream"))
        .unwrap_or(false);
    let mut parser = Parser::new(app, session_id, provider.protocol, recorder);

    if !is_sse {
        let raw = match response.text().await {
            Ok(raw) => raw,
            Err(error) => {
                return StreamOutcome {
                    stopped: false,
                    error: Some(format!("读取响应失败：{error}")),
                    tool_calls: Vec::new(),
                };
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
                    return StreamOutcome {
                        stopped: false,
                        error: Some(message),
                        tool_calls: Vec::new(),
                    };
                }

                parser.apply_full(&value);
                StreamOutcome {
                    stopped: false,
                    error: None,
                    tool_calls: parser.take_tool_calls(),
                }
            }
            Err(error) => StreamOutcome {
                stopped: false,
                error: Some(format!("响应解析失败：{error}")),
                tool_calls: Vec::new(),
            },
        };
    }

    let mut stream = response.bytes_stream();
    let mut buffer: Vec<u8> = Vec::new();
    let mut event_name = String::new();
    let mut data_lines: Vec<String> = Vec::new();
    let mut stopped = false;
    let mut error: Option<String> = None;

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
                }

                break;
            }
            Ok(Some(Ok(bytes))) => {
                buffer.extend_from_slice(&bytes);

                if let Err(message) =
                    feed_lines(&mut buffer, &mut event_name, &mut data_lines, &mut parser)
                {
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
                error = Some(message);
            }
        }

        if error.is_none() {
            if let Err(message) = dispatch(&mut event_name, &mut data_lines, &mut parser) {
                error = Some(message);
            }
        }
    }

    let tool_calls = if stopped || error.is_some() {
        Vec::new()
    } else {
        parser.take_tool_calls()
    };

    StreamOutcome {
        stopped,
        error,
        tool_calls,
    }
}
