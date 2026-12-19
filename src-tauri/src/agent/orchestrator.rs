use crate::agent::events::{emit_segment, emit_step};
use crate::agent::memory::ChatMessage;
use crate::agent::models::AgentStep;
use crate::agent::protocol;
use crate::agent::recorder::{Recorder, clip_detail};
use crate::agent::subagent::{SubAgentRuntime, role_label, run_subagent, task_arg};
use crate::agent::system::main_prompt;
use crate::agent::tools::{self, web::WebSearchState};
use crate::agent::{MAX_AGENT_STEPS, MAX_SUBAGENT_STEPS, MAX_TOOL_CALLS_PER_ROUND};
use crate::storage::models::{ModelConfig, ProviderConfig};
use serde_json::Value;
use tauri::AppHandle;
use tokio::sync::watch;

const MAX_TOOL_ROUNDS: usize = 12;
const MAX_SUBAGENTS_PER_TURN: usize = 6;

fn start_main_tool(
    app: &AppHandle,
    session_id: &str,
    recorder: &mut Recorder,
    name: &str,
    label: &str,
    args: &Value,
) -> AgentStep {
    let before = recorder.segment_count();
    let step = recorder.tool_started(name, label, args);

    if recorder.segment_count() > before {
        emit_segment(app, session_id);
    }

    emit_step(app, session_id, step.clone());
    step
}

fn step_limit_error() -> String {
    format!("已达到最大执行步数（{MAX_AGENT_STEPS} 步）上限")
}

pub async fn run_turns(
    app: &AppHandle,
    session_id: &str,
    workspace: &str,
    provider: &ProviderConfig,
    model: &ModelConfig,
    thinking_level: &str,
    sub_runtime: &SubAgentRuntime,
    multi_agent_enabled: bool,
    mut conversation: Vec<ChatMessage>,
    stop: &mut watch::Receiver<bool>,
    recorder: &mut Recorder,
    search_state: &WebSearchState,
) -> (bool, Option<String>) {
    let system_prompt = main_prompt(multi_agent_enabled);
    let mut stopped = false;
    let mut error: Option<String> = None;
    let mut subagent_count = 0usize;

    for round in 0..MAX_TOOL_ROUNDS {
        if recorder.step_count() >= MAX_AGENT_STEPS {
            error = Some(step_limit_error());
            break;
        }

        recorder.reset_round();
        let main_tools = tools::main_definitions(multi_agent_enabled, !search_state.disabled());
        let outcome = protocol::stream_chat(
            app,
            session_id,
            provider,
            model,
            thinking_level,
            &conversation,
            stop.clone(),
            recorder,
            &main_tools,
            &system_prompt,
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

        if outcome.tool_calls.len() > MAX_TOOL_CALLS_PER_ROUND {
            error = Some(format!(
                "单轮工具调用数量超过上限（{MAX_TOOL_CALLS_PER_ROUND}）"
            ));
            break;
        }

        if recorder.step_count() >= MAX_AGENT_STEPS {
            error = Some(step_limit_error());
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

            if recorder.step_count() >= MAX_AGENT_STEPS {
                error = Some(step_limit_error());
                break;
            }

            let args = tools::call_arguments(&call);
            let label = tools::label_of(&call.name);

            if call.name == "spawn_subagent" {
                let step = start_main_tool(app, session_id, recorder, &call.name, &label, &args);
                let role = role_label(&args);
                let task = task_arg(&args);
                let remaining = MAX_AGENT_STEPS.saturating_sub(recorder.step_count());
                let invalid = if !multi_agent_enabled {
                    Some("多 Agent 编排已在设置中关闭".to_string())
                } else if task.is_empty() {
                    Some("缺少参数：task".to_string())
                } else if subagent_count >= MAX_SUBAGENTS_PER_TURN {
                    Some("本轮子 Agent 委派数量已达上限".to_string())
                } else if remaining == 0 {
                    Some(step_limit_error())
                } else {
                    None
                };

                if let Some(detail) = invalid {
                    if let Some(snapshot) = recorder.tool_finished(&step.id, false, &detail) {
                        emit_step(app, session_id, snapshot);
                    }

                    conversation.push(ChatMessage::tool_result(
                        &call.id,
                        format!("子 Agent 执行失败：{detail}"),
                    ));
                    continue;
                }

                subagent_count += 1;
                let result = run_subagent(
                    app,
                    session_id,
                    workspace,
                    sub_runtime,
                    subagent_count,
                    &role,
                    &task,
                    remaining.min(MAX_SUBAGENT_STEPS),
                    stop,
                    search_state,
                )
                .await;
                recorder.absorb(result.steps, result.usage.clone(), result.thinking_ms);

                if result.stopped {
                    stopped = true;
                    break;
                }

                let ok = result.error.is_none();
                let detail = if let Some(message) = result.error {
                    message
                } else if result.text.is_empty() {
                    "子 Agent 未返回文本结果".to_string()
                } else {
                    result.text
                };

                if let Some(snapshot) = recorder.tool_finished(&step.id, ok, &detail) {
                    emit_step(app, session_id, snapshot);
                }

                let content = if ok {
                    clip_detail(&detail)
                } else {
                    format!("子 Agent 执行失败：{detail}")
                };
                conversation.push(ChatMessage::tool_result(&call.id, content));
                continue;
            }

            let step = start_main_tool(app, session_id, recorder, &call.name, &label, &args);
            let (ok, output) = tools::execute(&call, workspace, stop, search_state).await;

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

    (stopped, error)
}
