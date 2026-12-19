use super::Parser;
use serde_json::Value;

fn usage_of(value: &Value, parser: &mut Parser<'_>) {
    if let Some(usage) = value
        .get("response")
        .and_then(|response| response.get("usage"))
        .or_else(|| value.get("usage"))
        .filter(|item| !item.is_null())
    {
        parser.apply_responses_usage(usage);
    }
}

fn handle_output_item(parser: &mut Parser<'_>, item: &Value, from_done: bool) {
    let kind = item.get("type").and_then(Value::as_str);

    if kind != Some("function_call") {
        return;
    }

    let id = item
        .get("call_id")
        .or_else(|| item.get("id"))
        .and_then(Value::as_str);
    let name = item.get("name").and_then(Value::as_str);
    let key = item
        .get("id")
        .or_else(|| item.get("call_id"))
        .and_then(Value::as_str)
        .unwrap_or("0")
        .to_string();
    parser.start_tool(&key, id, name);

    if let Some(arguments) = item.get("arguments").and_then(Value::as_str) {
        if from_done {
            parser.set_tool_args(&key, arguments);
        } else {
            parser.append_tool_args(&key, arguments);
        }
    }
}

pub fn payload(parser: &mut Parser<'_>, value: &Value, kind: &str) -> Result<(), String> {
    match kind {
        "response.completed" | "response.done" => usage_of(value, parser),
        "response.failed" | "error" => {
            let message = value
                .get("response")
                .and_then(|item| item.get("error"))
                .and_then(|error| error.get("message"))
                .and_then(Value::as_str)
                .or_else(|| {
                    value
                        .get("error")
                        .and_then(|error| error.get("message"))
                        .and_then(Value::as_str)
                });
            return Err(message.unwrap_or("模型返回错误").to_string());
        }
        "response.output_item.added" => {
            if let Some(item) = value.get("item").or_else(|| value.get("output_item")) {
                handle_output_item(parser, item, false);
            }
        }
        "response.output_item.done" => {
            if let Some(item) = value.get("item").or_else(|| value.get("output_item")) {
                handle_output_item(parser, item, true);
            }
        }
        "response.function_call_arguments.delta" => {
            let key = value
                .get("item_id")
                .and_then(Value::as_str)
                .map(str::to_string)
                .or_else(|| {
                    value
                        .get("output_index")
                        .and_then(Value::as_u64)
                        .map(|index| index.to_string())
                })
                .unwrap_or_else(|| "0".to_string());
            let delta = value.get("delta").and_then(Value::as_str).unwrap_or("");
            parser.append_tool_args(&key, delta);
        }
        "response.output_text.delta" => {
            if let Some(text) = value.get("delta").and_then(Value::as_str) {
                parser.delta(text);
            }
        }
        "response.refusal.delta" => {
            if let Some(text) = value.get("delta").and_then(Value::as_str) {
                parser.delta(text);
            }
        }
        other if other.ends_with(".delta") && other.contains("reasoning") => {
            if let Some(text) = value.get("delta").and_then(Value::as_str) {
                parser.thinking(text);
            }
        }
        _ => {}
    }

    Ok(())
}

pub fn full(parser: &mut Parser<'_>, value: &Value) {
    if let Some(usage) = value.get("usage").filter(|item| !item.is_null()) {
        parser.apply_responses_usage(usage);
    }

    let Some(output) = value.get("output").and_then(Value::as_array) else {
        return;
    };

    for item in output {
        let kind = item.get("type").and_then(Value::as_str);

        if kind == Some("function_call") {
            handle_output_item(parser, item, true);
            continue;
        }

        let content = item.get("content").and_then(Value::as_array);

        for part in content.into_iter().flatten() {
            if kind == Some("reasoning") {
                if let Some(text) = part.get("text").and_then(Value::as_str) {
                    parser.thinking(text);
                }
            } else if matches!(
                part.get("type").and_then(Value::as_str),
                Some("output_text") | Some("text")
            ) {
                if let Some(text) = part.get("text").and_then(Value::as_str) {
                    parser.delta(text);
                }
            }
        }
    }
}
