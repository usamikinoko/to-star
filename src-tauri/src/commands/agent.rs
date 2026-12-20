use crate::agent::memory::window_messages;
use crate::agent::models::{
    AgentMessage, AgentSession, AgentSessionSummary, AgentTurnConfig, SendMessageRequest,
    SendMessageResult,
};
use crate::agent::orchestrator;
use crate::agent::recorder::{Recorder, now_ms};
use crate::agent::state::GenerationState;
use crate::agent::store;
use crate::agent::subagent::SubAgentRuntime;
use crate::agent::tools::web::WebSearchState;
use crate::storage::models::{ModelConfig, MultiAgentConfig, ProviderConfig};
use crate::storage::repository::{StoreState, with_store_read};
use tauri::{AppHandle, State};

const TITLE_LIMIT: usize = 40;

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

fn resolve_sub_runtime(
    app: &AppHandle,
    state: &StoreState,
    config: &MultiAgentConfig,
    main_thinking: &str,
    provider: &ProviderConfig,
    model: &ModelConfig,
) -> Result<SubAgentRuntime, String> {
    let fallback = SubAgentRuntime {
        provider: provider.clone(),
        model: model.clone(),
        thinking_level: main_thinking.to_string(),
    };

    if !config.enabled || config.sub_agent_model != "custom" {
        return Ok(fallback);
    }

    let (Some(provider_id), Some(model_id)) = (
        config.sub_agent_provider_id.as_deref(),
        config.sub_agent_model_id.as_deref(),
    ) else {
        return Ok(fallback);
    };

    let Some((sub_provider, sub_model)) = resolved_config(app, state, provider_id, model_id)?
    else {
        return Ok(fallback);
    };
    let thinking = config
        .sub_agent_thinking_level
        .clone()
        .filter(|level| !level.trim().is_empty())
        .unwrap_or_else(|| main_thinking.to_string());

    Ok(SubAgentRuntime {
        provider: sub_provider,
        model: sub_model,
        thinking_level: thinking,
    })
}

fn failure(error: String) -> SendMessageResult {
    SendMessageResult {
        message: None,
        error: Some(error),
    }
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

#[tauri::command]
pub fn create_session(app: AppHandle) -> Result<AgentSessionSummary, String> {
    store::create_session(&app)
}

#[tauri::command]
pub fn list_sessions(app: AppHandle) -> Result<Vec<AgentSessionSummary>, String> {
    store::list_sessions(&app)
}

#[tauri::command]
pub fn search_sessions(
    app: AppHandle,
    keyword: String,
) -> Result<Vec<AgentSessionSummary>, String> {
    store::search_sessions(&app, &keyword)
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
    let multi_agent = with_store_read(state.inner(), &app, |data| Ok(data.multi_agent.clone()))?;
    let sub_runtime = resolve_sub_runtime(
        &app,
        state.inner(),
        &multi_agent,
        &request.thinking_level,
        &provider,
        &model,
    )?;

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
    session.last_config = Some(AgentTurnConfig {
        provider_id: request.provider_id.clone(),
        model_id: request.model_id.clone(),
        thinking_level: request.thinking_level.clone(),
    });
    session.messages.push(AgentMessage {
        role: "user".to_string(),
        text: text.clone(),
        steps: None,
        segments: None,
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
    let search_state = WebSearchState::default();
    let (stopped, error) = orchestrator::run_turns(
        &app,
        &request.session_id,
        &session.workspace,
        &provider,
        &model,
        &request.thinking_level,
        &sub_runtime,
        multi_agent.enabled,
        messages,
        &mut stop,
        &mut recorder,
        &search_state,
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
