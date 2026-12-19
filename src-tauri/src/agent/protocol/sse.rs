use super::parser::Parser;

pub(super) fn dispatch(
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

pub(super) fn process_line(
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

pub(super) fn feed_lines(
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
