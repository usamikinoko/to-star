use super::Parser;
use serde_json::Value;

pub fn payload(parser: &mut Parser<'_>, value: &Value, kind: &str) -> Result<(), String> {
    match kind {
        "message_start" => {
            if let Some(usage) = value
                .get("message")
                .and_then(|message| message.get("usage"))
                .filter(|item| !item.is_null())
            {
                parser.apply_anthropic_usage(usage);
            }
        }
        "message_delta" => {
            if let Some(usage) = value.get("usage").filter(|item| !item.is_null()) {
                parser.apply_anthropic_usage(usage);
            }
        }
        "content_block_start" => {
            let key = value
                .get("index")
                .and_then(Value::as_u64)
                .unwrap_or(0)
                .to_string();
            let Some(block) = value.get("content_block") else {
                return Ok(());
            };

            match block.get("type").and_then(Value::as_str) {
                Some("thinking") => {
                    if let Some(text) = block.get("thinking").and_then(Value::as_str) {
                        parser.thinking(text);
                    }
                }
                Some("text") => {
                    if let Some(text) = block.get("text").and_then(Value::as_str) {
                        parser.delta(text);
                    }
                }
                Some("tool_use") => {
                    let id = block.get("id").and_then(Value::as_str);
                    let name = block.get("name").and_then(Value::as_str);
                    parser.start_tool(&key, id, name);

                    if let Some(input) = block
                        .get("input")
                        .filter(|item| item.as_object().map(|map| !map.is_empty()).unwrap_or(false))
                    {
                        parser.set_tool_args(&key, &input.to_string());
                    }
                }
                _ => {}
            }
        }
        "content_block_delta" => {
            let key = value
                .get("index")
                .and_then(Value::as_u64)
                .unwrap_or(0)
                .to_string();
            let Some(delta) = value.get("delta") else {
                return Ok(());
            };

            match delta.get("type").and_then(Value::as_str) {
                Some("thinking_delta") => {
                    if let Some(text) = delta.get("thinking").and_then(Value::as_str) {
                        parser.thinking(text);
                    }
                }
                Some("text_delta") => {
                    if let Some(text) = delta.get("text").and_then(Value::as_str) {
                        parser.delta(text);
                    }
                }
                Some("input_json_delta") => {
                    if let Some(text) = delta.get("partial_json").and_then(Value::as_str) {
                        parser.append_tool_args(&key, text);
                    }
                }
                _ => {}
            }
        }
        "error" => {
            let message = value
                .get("error")
                .and_then(|error| error.get("message"))
                .and_then(Value::as_str)
                .unwrap_or("模型返回错误");
            return Err(message.to_string());
        }
        _ => {}
    }

    Ok(())
}

pub fn full(parser: &mut Parser<'_>, value: &Value) {
    if let Some(usage) = value.get("usage").filter(|item| !item.is_null()) {
        parser.apply_anthropic_usage(usage);
    }

    let content = value.get("content").and_then(Value::as_array);

    for (index, part) in content.into_iter().flatten().enumerate() {
        match part.get("type").and_then(Value::as_str) {
            Some("thinking") => {
                if let Some(text) = part.get("thinking").and_then(Value::as_str) {
                    parser.thinking(text);
                }
            }
            Some("text") => {
                if let Some(text) = part.get("text").and_then(Value::as_str) {
                    parser.delta(text);
                }
            }
            Some("tool_use") => {
                let key = index.to_string();
                parser.start_tool(
                    &key,
                    part.get("id").and_then(Value::as_str),
                    part.get("name").and_then(Value::as_str),
                );

                if let Some(input) = part.get("input") {
                    parser.set_tool_args(&key, &input.to_string());
                }
            }
            _ => {}
        }
    }
}
