use super::Parser;
use serde_json::Value;

fn handle_delta(parser: &mut Parser<'_>, delta: &Value) {
    for key in ["reasoning_content", "reasoning", "thinking"] {
        if let Some(text) = delta.get(key).and_then(Value::as_str) {
            parser.thinking(text);
        }
    }

    match delta.get("content") {
        Some(Value::String(text)) => parser.delta(text),
        Some(Value::Array(parts)) => {
            for part in parts {
                if part.get("type").and_then(Value::as_str) != Some("text") {
                    continue;
                }

                if let Some(text) = part.get("text").and_then(Value::as_str) {
                    parser.delta(text);
                }
            }
        }
        _ => {}
    }

    let Some(calls) = delta.get("tool_calls").and_then(Value::as_array) else {
        return;
    };

    for (position, call) in calls.iter().enumerate() {
        let index = call
            .get("index")
            .and_then(Value::as_u64)
            .map(|value| value as usize)
            .unwrap_or(position);
        let key = index.to_string();
        let id = call.get("id").and_then(Value::as_str);
        let function = call.get("function");
        let name = function
            .and_then(|item| item.get("name"))
            .and_then(Value::as_str);
        parser.start_tool(&key, id, name);

        if let Some(args) = function
            .and_then(|item| item.get("arguments"))
            .and_then(Value::as_str)
        {
            parser.append_tool_args(&key, args);
        }
    }
}

pub fn payload(parser: &mut Parser<'_>, value: &Value) {
    if let Some(usage) = value.get("usage").filter(|item| !item.is_null()) {
        parser.apply_chat_usage(usage);
    }

    let choice = value
        .get("choices")
        .and_then(Value::as_array)
        .and_then(|items| items.first());
    let delta = choice.and_then(|item| item.get("delta"));
    let message = choice.and_then(|item| item.get("message"));

    if let Some(delta) = delta {
        handle_delta(parser, delta);
    } else if let Some(message) = message {
        handle_delta(parser, message);
    }
}

pub fn full(parser: &mut Parser<'_>, value: &Value) {
    if let Some(usage) = value.get("usage").filter(|item| !item.is_null()) {
        parser.apply_chat_usage(usage);
    }

    if let Some(message) = value
        .get("choices")
        .and_then(Value::as_array)
        .and_then(|items| items.first())
        .and_then(|choice| choice.get("message"))
    {
        handle_delta(parser, message);
    }
}
