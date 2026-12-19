use crate::agent::models::{AgentStep, AgentStreamEvent};
use tauri::{AppHandle, Emitter};

pub fn emit_step(app: &AppHandle, session_id: &str, step: AgentStep) {
    let payload = AgentStreamEvent {
        kind: "step".to_string(),
        session_id: session_id.to_string(),
        text: String::new(),
        step: Some(step),
        segment: None,
        segment_count: None,
        remove_steps: None,
    };
    let _ = app.emit("agent-event", payload);
}

pub fn emit_segment(app: &AppHandle, session_id: &str) {
    let payload = AgentStreamEvent {
        kind: "segment".to_string(),
        session_id: session_id.to_string(),
        text: String::new(),
        step: None,
        segment: None,
        segment_count: None,
        remove_steps: None,
    };
    let _ = app.emit("agent-event", payload);
}
