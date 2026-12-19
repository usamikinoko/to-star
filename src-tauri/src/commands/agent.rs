use crate::agent::memory::{ChatMessage, window_messages};
use crate::agent::models::{
    AgentMessage, AgentSession, AgentSessionSummary, AgentStep, AgentStreamEvent,
    SendMessageRequest, SendMessageResult,
};
use crate::agent::protocol;
use crate::agent::recorder::{Recorder, now_ms};
use crate::agent::state::GenerationState;
use crate::agent::store;
use crate::agent::tools;
use crate::storage::models::{ModelConfig, ProviderConfig};
use crate::storage::repository::{StoreState, with_store_read};
use tauri::{AppHandle, Emitter, State};

const TITLE_LIMIT: usize = 40;
const MAX_TOOL_ROUNDS: usize = 12;

fn title_of(text: &str) -> String {
    text.trim()
        .lines()
        .next()
        .unwrap_or("")
        .trim()
        .chars()
        .take(TITLE_LIMIT)
        .collect()
}

fn resolved_config(
    app: &AppHandle,
    state: &StoreState,
    provider_id: &str,
    model_id: &str,
) -> Result<Option<(ProviderConfig, ModelConfig)>, String> {
    with_store_read(state, app, |data| {
        let Some(provider) = data
            .providers
            .iter()
            .find(|provider| provider.id == provider_id)
        else {
            return Ok(None);
        };
        let Some(model) = provider.models.iter().find(|model| model.id == model_id) else {
            return Ok(None);
        };

        Ok(Some((provider.clone(), model.clone())))
    })
}

fn failure(error: String) -> SendMessageResult {
    SendMessageResult {
        message: None,
        error: Some(error),
    }
}

fn emit_step(app: &AppHandle, session_id: &str, step: AgentStep) {
    let payload = AgentStreamEvent {
        kind: "step".to_string(),
        session_id: session_id.to_string(),
        text: String::new(),
        step: Some(step),
    };
    let _ = app.emit("agent-event", payload);
}

fn record_failure(
    app: &AppHandle,
    session_id: &str,
    error: &str,
    stopped: bool,
    recorder: Recorder,
) -> SendMessageResult {
    let failed = !error.is_empty() && !stopped;
    let has_content = !recorder.is_empty();
    let message = if has_content || (!stopped && error.is_empty()) {
        Some(recorder.finish(stopped, failed))
    } else {
        None
    };

    if let Some(assistant) = message.as_ref() {
        persist_assistant(app, session_id, assistant);
    }

    SendMessageResult {
        message,
        error: if error.is_empty() {
            None
        } else {
            Some(error.to_string())
        },
    }
}

fn persist_assistant(app: &AppHandle, session_id: &str, assistant: &AgentMessage) {
    let Ok(mut session) = store::get_session(app, session_id) else {
        return;
    };

    session.messages.push(assistant.clone());
    session.updated_at = assistant.finished_at.unwrap_or_else(now_ms);
    let _ = store::save_session(app, &session);
}

async fn run_turns(
    app: &AppHandle,
    session_id: &str,
    workspace: &str,
    provider: &ProviderConfig,
    model: &ModelConfig,
    thinking_level: &str,
    mut conversation: Vec<ChatMessage>,
    stop: &mut tokio::sync::watch::Receiver<bool>,
    recorder: &mut Recorder,
) -> (bool, Option<String>) {
    let mut stopped = false;
    let mut error: Option<String> = None;

    for round in 0..MAX_TOOL_ROUNDS {
        recorder.reset_round();
        let outcome = protocol::stream_chat(
            app,
            session_id,
            provider,
            model,
            thinking_level,
            &conversation,
            stop.clone(),
            recorder,
        )
        .await;

        if outcome.stopped {
            stopped = true;
            break;
        }

        if let Some(message) = outcome.error.clone() {
            error = Some(message);
            break;
        }

        if outcome.tool_calls.is_empty() {
            break;
        }

        if round + 1 >= MAX_TOOL_ROUNDS {
            error = Some("工具调用轮次超过上限".to_string());
            break;
        }

        conversation.push(ChatMessage {
            role: "assistant".to_string(),
            content: recorder.tail_round_text(),
            tool_calls: outcome.tool_calls.clone(),
            tool_call_id: None,
        });

        for call in outcome.tool_calls {
            if *stop.borrow() {
                stopped = true;
                break;
            }

            let args = tools::call_arguments(&call);
            let label = tools::label_of(&call.name);
            let step = recorder.tool_started(&call.name, &label, &args);
            emit_step(app, session_id, step.clone());

            let (ok, output) = tools::execute(&call, workspace, stop).await;
            if let Some(snapshot) = recorder.tool_finished(&step.id, ok, &output) {
                emit_step(app, session_id, snapshot);
            }

            let content = if ok {
                output
            } else {
                format!("工具执行失败：{output}")
            };
            conversation.push(ChatMessage::tool_result(&call.id, content));

            if *stop.borrow() {
                stopped = true;
                break;
            }
        }

        if stopped {
            break;
        }
    }

    (stopped, error)
}

#[tauri::command]
pub fn create_session(app: AppHandle) -> Result<AgentSessionSummary, String> {
    store::create_session(&app)
}

#[tauri::command]
pub fn list_sessions(app: AppHandle) -> Result<Vec<AgentSessionSummary>, String> {
    store::list_sessions(&app)
}

#[tauri::command]
pub fn get_session(app: AppHandle, id: String) -> Result<AgentSession, String> {
    store::get_session(&app, &id)
}

#[tauri::command]
pub fn delete_session(
    app: AppHandle,
    generation: State<'_, GenerationState>,
    id: String,
) -> Result<(), String> {
    generation.stop(&id);
    let result = store::delete_session(&app, &id);
    generation.finish(&id);
    result
}

#[tauri::command]
pub fn reveal_session(app: AppHandle, id: String) -> Result<(), String> {
    store::reveal_session(&app, &id)
}

#[tauri::command]
pub fn rename_session(
    app: AppHandle,
    id: String,
    title: String,
) -> Result<AgentSessionSummary, String> {
    store::rename_session(&app, &id, &title)
}

#[tauri::command]
pub fn undo_session_turn(app: AppHandle, id: String, index: usize) -> Result<AgentSession, String> {
    store::undo_session_turn(&app, &id, index)
}

#[tauri::command]
pub fn stop_generation(generation: State<'_, GenerationState>, session_id: String) {
    generation.stop(&session_id);
}

#[tauri::command]
pub async fn send_message(
    app: AppHandle,
    state: State<'_, StoreState>,
    generation: State<'_, GenerationState>,
    request: SendMessageRequest,
) -> Result<SendMessageResult, String> {
    let text = request.text.trim().to_string();

    if text.is_empty() {
        return Ok(failure("消息不能为空".to_string()));
    }

    let Some((provider, model)) =
        resolved_config(&app, state.inner(), &request.provider_id, &request.model_id)?
    else {
        return Ok(failure("未找到可用的模型配置".to_string()));
    };

    let mut session = store::get_session(&app, &request.session_id)?;
    let mut stop = match generation.start(&request.session_id) {
        Ok(stop) => stop,
        Err(error) => return Ok(failure(error)),
    };

    if session.title.trim().is_empty() {
        session.title = title_of(&text);
    }

    let started_at = now_ms();
    session.updated_at = started_at;
    session.messages.push(AgentMessage {
        role: "user".to_string(),
        text: text.clone(),
        steps: None,
        usage: None,
        started_at: Some(started_at),
        finished_at: None,
        duration_ms: None,
        thinking_ms: None,
        model: None,
        stopped: false,
    });

    if let Err(error) = store::save_session(&app, &session) {
        generation.finish(&request.session_id);
        return Err(error);
    }

    let messages = window_messages(&session.messages);
    let mut recorder = Recorder::new(&model.id);
    let (stopped, error) = run_turns(
        &app,
        &request.session_id,
        &session.workspace,
        &provider,
        &model,
        &request.thinking_level,
        messages,
        &mut stop,
        &mut recorder,
    )
    .await;
    generation.finish(&request.session_id);

    let result = record_failure(
        &app,
        &request.session_id,
        &error.unwrap_or_default(),
        stopped,
        recorder,
    );
    Ok(result)
}
