use crate::agent::delegation::{DelegateSpec, depends_on_arg, key_arg, run_delegations};
use crate::agent::events::{emit_segment, emit_step};
use crate::agent::memory::ChatMessage;
use crate::agent::models::{AgentStep, RequestLimits, ToolCall};
use crate::agent::protocol;
use crate::agent::recorder::{Recorder, clip_detail};
use crate::agent::security::{ApprovalState, Authorization, authorize};
use crate::agent::subagent::{SubAgentRuntime, role_label, task_arg};
use crate::agent::system::main_prompt;
use crate::agent::tools::{self, web::WebSearchState};
use crate::agent::{MAX_AGENT_STEPS, MAX_SUBAGENT_STEPS, MAX_TOOL_CALLS_PER_ROUND};
use crate::storage::models::{ModelConfig, ProviderConfig, ToolPolicy};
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
    delegation_id: Option<&str>,
) -> AgentStep {
    let before = recorder.segment_count();
    let step = match delegation_id {
        Some(id) => recorder.tool_started_delegated(name, label, args, id),
        None => recorder.tool_started(name, label, args),
    };

    if recorder.segment_count() > before {
        emit_segment(app, session_id);
    }

    emit_step(app, session_id, step.clone());
    step
}

fn finish_tool(
    app: &AppHandle,
    session_id: &str,
    recorder: &mut Recorder,
    step_id: &str,
    ok: bool,
    detail: &str,
) {
    if let Some(snapshot) = recorder.tool_finished(step_id, ok, detail) {
        emit_step(app, session_id, snapshot);
    }
}

fn step_limit_error() -> String {
    format!("已达到最大执行步数（{MAX_AGENT_STEPS} 步）上限")
}

async fn run_regular_tool(
    app: &AppHandle,
    session_id: &str,
    workspace: &str,
    call: &ToolCall,
    recorder: &mut Recorder,
    policy: &ToolPolicy,
    approvals: &ApprovalState,
    stop: &mut watch::Receiver<bool>,
    search_state: &WebSearchState,
) -> Option<(bool, String)> {
    let args = tools::call_arguments(call);
    let label = tools::label_of(&call.name);
    let step = start_main_tool(app, session_id, recorder, &call.name, &label, &args, None);

    match authorize(app, session_id, policy, call, &args, approvals, stop).await {
        Authorization::Stopped => None,
        Authorization::Denied(reason) => {
            let detail = format!("工具权限受限：{reason}");
            finish_tool(app, session_id, recorder, &step.id, false, &detail);
            Some((false, format!("工具执行失败：{detail}")))
        }
        Authorization::Allowed => {
            let (ok, output) = tools::execute(call, workspace, stop, search_state).await;
            finish_tool(app, session_id, recorder, &step.id, ok, &output);
            let content = if ok {
                output
            } else {
                format!("工具执行失败：{output}")
            };
            Some((*stop.borrow(), content))
        }
    }
}

struct SpawnPlan {
    call_index: usize,
    step: AgentStep,
}

pub async fn run_turns(
    app: &AppHandle,
    session_id: &str,
    workspace: &str,
    provider: &ProviderConfig,
    model: &ModelConfig,
    thinking_level: &str,
    limits: &RequestLimits,
    sub_runtime: &SubAgentRuntime,
    policy: &ToolPolicy,
    approvals: &ApprovalState,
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
            limits,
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

        let calls = outcome.tool_calls;
        conversation.push(ChatMessage {
            role: "assistant".to_string(),
            content: recorder.tail_round_text(),
            tool_calls: calls.clone(),
            tool_call_id: None,
        });

        let mut results: Vec<Option<String>> = vec![None; calls.len()];
        let mut spawn_calls: Vec<(usize, ToolCall)> = Vec::new();

        for (call_index, call) in calls.iter().enumerate() {
            if call.name == "spawn_subagent" {
                spawn_calls.push((call_index, call.clone()));
                continue;
            }

            if *stop.borrow() {
                stopped = true;
                break;
            }

            if recorder.step_count() >= MAX_AGENT_STEPS {
                error = Some(step_limit_error());
                break;
            }

            match run_regular_tool(
                app,
                session_id,
                workspace,
                call,
                recorder,
                policy,
                approvals,
                stop,
                search_state,
            )
            .await
            {
                Some((was_stopped, content)) => {
                    results[call_index] = Some(content);
                    if was_stopped {
                        stopped = true;
                        break;
                    }
                }
                None => {
                    stopped = true;
                    break;
                }
            }
        }

        if stopped || error.is_some() {
            break;
        }

        if !spawn_calls.is_empty() {
            let mut specs: Vec<DelegateSpec> = Vec::new();
            let mut metas: Vec<SpawnPlan> = Vec::new();

            for (call_index, call) in spawn_calls {
                if recorder.step_count() >= MAX_AGENT_STEPS {
                    error = Some(step_limit_error());
                    break;
                }

                let args = tools::call_arguments(&call);
                let label = tools::label_of(&call.name);
                let role = role_label(&args);
                let task = task_arg(&args);
                let invalid = if !multi_agent_enabled {
                    Some("多 Agent 编排已在设置中关闭".to_string())
                } else if task.is_empty() {
                    Some("缺少参数：task".to_string())
                } else if subagent_count >= MAX_SUBAGENTS_PER_TURN {
                    Some("本轮子 Agent 委派数量已达上限".to_string())
                } else {
                    None
                };
                let valid = invalid.is_none();

                if valid {
                    subagent_count += 1;
                }

                let agent_id = format!("sub-{subagent_count}");
                let step = start_main_tool(
                    app,
                    session_id,
                    recorder,
                    &call.name,
                    &label,
                    &args,
                    if valid { Some(agent_id.as_str()) } else { None },
                );

                if let Some(detail) = invalid {
                    finish_tool(app, session_id, recorder, &step.id, false, &detail);
                    results[call_index] = Some(format!("子 Agent 执行失败：{detail}"));
                    continue;
                }

                if MAX_AGENT_STEPS.saturating_sub(recorder.step_count()) == 0 {
                    let detail = step_limit_error();
                    finish_tool(app, session_id, recorder, &step.id, false, &detail);
                    results[call_index] = Some(format!("子 Agent 执行失败：{detail}"));
                    continue;
                }

                specs.push(DelegateSpec {
                    call_id: call.id.clone(),
                    agent_id,
                    index: subagent_count,
                    role,
                    task,
                    key: key_arg(&args),
                    depends_on: depends_on_arg(&args),
                    max_steps: 1,
                    invalid: None,
                });
                metas.push(SpawnPlan { call_index, step });
            }

            if error.is_some() {
                break;
            }

            if !specs.is_empty() {
                let remaining = MAX_AGENT_STEPS.saturating_sub(recorder.step_count());
                let per_limit = (remaining / specs.len()).clamp(1, MAX_SUBAGENT_STEPS);
                for spec in &mut specs {
                    spec.max_steps = per_limit;
                }
                let outcomes = run_delegations(
                    app,
                    session_id,
                    workspace,
                    sub_runtime,
                    &specs,
                    stop,
                    search_state,
                    policy,
                    approvals,
                )
                .await;

                for (outcome, meta) in outcomes.into_iter().zip(metas.into_iter()) {
                    recorder.absorb(outcome.steps, outcome.usage.clone(), outcome.thinking_ms);
                    if outcome.stopped {
                        stopped = true;
                        break;
                    }

                    let ok = outcome.error.is_none();
                    let detail = if let Some(message) = outcome.error {
                        message
                    } else if outcome.text.is_empty() {
                        "子 Agent 未返回文本结果".to_string()
                    } else {
                        outcome.text
                    };
                    finish_tool(app, session_id, recorder, &meta.step.id, ok, &detail);
                    let content = if ok {
                        clip_detail(&detail)
                    } else {
                        format!("子 Agent 执行失败：{detail}")
                    };
                    results[meta.call_index] = Some(content);
                }
            }

            if stopped {
                break;
            }
        }

        if stopped || error.is_some() {
            break;
        }

        for (call, result) in calls.iter().zip(results.into_iter()) {
            let content = result.unwrap_or_else(|| "工具执行失败：未执行".to_string());
            conversation.push(ChatMessage::tool_result(&call.id, content));
        }
    }

    (stopped, error)
}
