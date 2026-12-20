use crate::agent::archive::{self, SessionExportResult};
use crate::agent::memory::{context_window, resolve_output_tokens};
use crate::agent::models::{
    AgentMessage, AgentSession, AgentSessionSummary, AgentTurnConfig, RequestLimits,
    SendMessageRequest, SendMessageResult,
};
use crate::agent::orchestrator;
use crate::agent::recorder::{Recorder, now_ms};
use crate::agent::security::{self, ApprovalState};
use crate::agent::state::GenerationState;
use crate::agent::store;
use crate::agent::subagent::SubAgentRuntime;
use crate::agent::tools::web::WebSearchState;
use crate::storage::models::{ContextConfig, ModelConfig, MultiAgentConfig, ProviderConfig};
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

fn request_limits(model: &ModelConfig, config: &ContextConfig) -> RequestLimits {
    RequestLimits {
        max_output_tokens: resolve_output_tokens(model.max_output_tokens, config),
        prompt_cache: config.prompt_cache,
    }
}

fn resolve_sub_runtime(
    app: &AppHandle,
    state: &StoreState,
    config: &MultiAgentConfig,
    context: &ContextConfig,
    main_thinking: &str,
    provider: &ProviderConfig,
    model: &ModelConfig,
) -> Result<SubAgentRuntime, String> {
    let fallback = SubAgentRuntime {
        provider: provider.clone(),
        model: model.clone(),
        thinking_level: main_thinking.to_string(),
        limits: request_limits(model, context),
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
        model: sub_model.clone(),
        thinking_level: thinking,
        limits: request_limits(&sub_model, context),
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
pub fn set_session_archived(
    app: AppHandle,
    id: String,
    archived: bool,
) -> Result<AgentSessionSummary, String> {
    store::set_session_archived(&app, &id, archived)
}

#[tauri::command]
pub fn export_session(app: AppHandle, id: String) -> Result<SessionExportResult, String> {
    archive::export_session(&app, &id)
}

#[tauri::command]
pub fn import_session(app: AppHandle, payload: String) -> Result<AgentSessionSummary, String> {
    archive::import_session(&app, &payload)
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
    approvals: State<'_, ApprovalState>,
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
    let (multi_agent, context_config, security_config) =
        with_store_read(state.inner(), &app, |data| {
            Ok((
                data.multi_agent.clone(),
                data.context.clone(),
                data.security.clone(),
            ))
        })?;
    let main_limits = request_limits(&model, &context_config);
    let sub_runtime = resolve_sub_runtime(
        &app,
        state.inner(),
        &multi_agent,
        &context_config,
        &request.thinking_level,
        &provider,
        &model,
    )?;

    let mut session = store::get_session(&app, &request.session_id)?;
    let policy = security::effective_policy(&security_config, &session.workspace);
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
        context: None,
        trace: None,
    });

    if let Err(error) = store::save_session(&app, &session) {
        generation.finish(&request.session_id);
        return Err(error);
    }

    let window = context_window(
        &session.messages,
        model.context_window,
        model.max_output_tokens,
        &context_config,
    );
    let messages = window.messages;
    let mut recorder = Recorder::new(&model.id);
    recorder.set_context(window.info);
    let search_state = WebSearchState::default();
    let (stopped, error) = orchestrator::run_turns(
        &app,
        &request.session_id,
        &session.workspace,
        &provider,
        &model,
        &request.thinking_level,
        &main_limits,
        &sub_runtime,
        &policy,
        approvals.inner(),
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
