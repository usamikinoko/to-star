use crate::agent::events::emit_step;
use crate::agent::memory::ChatMessage;
use crate::agent::models::{AgentStep, AgentStepAgent, AgentUsage, RequestLimits};
use crate::agent::protocol;
use crate::agent::recorder::Recorder;
use crate::agent::security::{ApprovalState, Authorization, authorize};
use crate::agent::system::SUBAGENT_PROMPT;
use crate::agent::tools::{self, web::WebSearchState};
use crate::agent::{MAX_SUBAGENT_STEPS, MAX_TOOL_CALLS_PER_ROUND};
use crate::storage::models::{ModelConfig, ProviderConfig, ToolPolicy};
use tauri::AppHandle;
use tokio::sync::watch;

const MAX_SUBAGENT_ROUNDS: usize = 8;

#[derive(Clone)]
pub struct SubAgentRuntime {
    pub provider: ProviderConfig,
    pub model: ModelConfig,
    pub thinking_level: String,
    pub limits: RequestLimits,
}

pub struct SubAgentOutcome {
    pub stopped: bool,
    pub error: Option<String>,
    pub text: String,
    pub steps: Vec<AgentStep>,
    pub usage: AgentUsage,
    pub thinking_ms: u64,
}

fn text_arg(args: &serde_json::Value, key: &str) -> String {
    args.get(key)
        .and_then(serde_json::Value::as_str)
        .unwrap_or("")
        .trim()
        .to_string()
}

fn step_limit_message(limit: usize) -> String {
    format!("子 Agent 已达到最大执行步数（{limit} 步）上限")
}

pub async fn run_subagent(
    app: &AppHandle,
    session_id: &str,
    workspace: &str,
    runtime: &SubAgentRuntime,
    index: usize,
    role: &str,
    task: &str,
    max_steps: usize,
    stop: &mut watch::Receiver<bool>,
    search_state: &WebSearchState,
    policy: &ToolPolicy,
    approvals: &ApprovalState,
) -> SubAgentOutcome {
    let limit = max_steps.min(MAX_SUBAGENT_STEPS);
    let id = format!("sub-{index}");
    let agent = AgentStepAgent {
        id: id.clone(),
        name: format!("子 Agent {index}"),
        role: role.to_string(),
        task: Some(task.to_string()),
        model: Some(runtime.model.id.clone()),
    };
    let mut recorder = Recorder::for_agent(&runtime.model.id, &format!("{id}-"), agent);
    let mut conversation = vec![ChatMessage::text("user", task)];
    let mut stopped = false;
    let mut error: Option<String> = None;

    for round in 0..MAX_SUBAGENT_ROUNDS {
        if recorder.step_count() >= limit {
            error = Some(step_limit_message(limit));
            break;
        }

        recorder.reset_round();
        let worker_tools = tools::worker_definitions(!search_state.disabled());
        let outcome = protocol::stream_chat(
            app,
            session_id,
            &runtime.provider,
            &runtime.model,
            &runtime.thinking_level,
            &conversation,
            stop.clone(),
            &mut recorder,
            &worker_tools,
            SUBAGENT_PROMPT,
            &runtime.limits,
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

        if round + 1 >= MAX_SUBAGENT_ROUNDS {
            error = Some("子 Agent 工具调用轮次超过上限".to_string());
            break;
        }

        if outcome.tool_calls.len() > MAX_TOOL_CALLS_PER_ROUND {
            error = Some(format!(
                "子 Agent 单轮工具调用数量超过上限（{MAX_TOOL_CALLS_PER_ROUND}）"
            ));
            break;
        }

        if recorder.step_count() >= limit {
            error = Some(step_limit_message(limit));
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

            if recorder.step_count() >= limit {
                error = Some(step_limit_message(limit));
                break;
            }

            let args = tools::call_arguments(&call);
            let label = tools::label_of(&call.name);
            let step = recorder.tool_started(&call.name, &label, &args);
            emit_step(app, session_id, step.clone());
            let (ok, output) =
                match authorize(app, session_id, policy, &call, &args, approvals, stop).await {
                    Authorization::Allowed => {
                        tools::execute(&call, workspace, stop, search_state).await
                    }
                    Authorization::Stopped => {
                        stopped = true;
                        break;
                    }
                    Authorization::Denied(reason) => (false, format!("工具权限受限：{reason}")),
                };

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

        if stopped || error.is_some() {
            break;
        }
    }

    let failed = error.is_some() && !stopped;
    let message = recorder.finish(stopped, failed);

    SubAgentOutcome {
        stopped,
        error,
        text: message.text.trim().to_string(),
        steps: message.steps.unwrap_or_default(),
        usage: message.usage.unwrap_or_default(),
        thinking_ms: message.thinking_ms.unwrap_or_default(),
    }
}

pub fn role_label(args: &serde_json::Value) -> String {
    let role = text_arg(args, "name");
    if role.is_empty() {
        "通用执行".to_string()
    } else {
        role
    }
}

pub fn task_arg(args: &serde_json::Value) -> String {
    text_arg(args, "task")
}
