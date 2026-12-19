use crate::agent::memory::ChatMessage;
use crate::agent::models::{AgentStep, AgentStepAgent, AgentStreamEvent, AgentUsage};
use crate::agent::protocol;
use crate::agent::recorder::{Recorder, clip_detail};
use crate::agent::system::{SUBAGENT_PROMPT, main_prompt};
use crate::agent::tools::{self, ToolDef};
use crate::storage::models::{ModelConfig, ProviderConfig};
use serde_json::Value;
use tauri::{AppHandle, Emitter};
use tokio::sync::watch;

pub const MAX_TOOL_ROUNDS: usize = 12;
const MAX_SUBAGENT_ROUNDS: usize = 8;
const MAX_SUBAGENTS_PER_TURN: usize = 6;

#[derive(Clone)]
pub struct SubAgentRuntime {
    pub provider: ProviderConfig,
    pub model: ModelConfig,
    pub thinking_level: String,
}

struct SubAgentOutcome {
    stopped: bool,
    error: Option<String>,
    text: String,
    steps: Vec<AgentStep>,
    usage: AgentUsage,
    thinking_ms: u64,
}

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

fn emit_segment(app: &AppHandle, session_id: &str) {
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

fn text_arg(args: &Value, key: &str) -> String {
    args.get(key)
        .and_then(Value::as_str)
        .unwrap_or("")
        .trim()
        .to_string()
}

async fn run_subagent(
    app: &AppHandle,
    session_id: &str,
    workspace: &str,
    runtime: &SubAgentRuntime,
    tools: &[ToolDef],
    index: usize,
    role: &str,
    task: &str,
    stop: &mut watch::Receiver<bool>,
) -> SubAgentOutcome {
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
        recorder.reset_round();
        let outcome = protocol::stream_chat(
            app,
            session_id,
            &runtime.provider,
            &runtime.model,
            &runtime.thinking_level,
            &conversation,
            stop.clone(),
            &mut recorder,
            tools,
            SUBAGENT_PROMPT,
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
) -> (bool, Option<String>) {
    let worker_tools = tools::definitions();
    let main_tools = tools::main_definitions(multi_agent_enabled);
    let system_prompt = main_prompt(multi_agent_enabled);
    let mut stopped = false;
    let mut error: Option<String> = None;
    let mut subagent_count = 0usize;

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

            if call.name == "spawn_subagent" {
                let step = start_main_tool(app, session_id, recorder, &call.name, &label, &args);
                let role = text_arg(&args, "name");
                let task = text_arg(&args, "task");
                let invalid = if !multi_agent_enabled {
                    Some("多 Agent 编排已在设置中关闭".to_string())
                } else if task.is_empty() {
                    Some("缺少参数：task".to_string())
                } else if subagent_count >= MAX_SUBAGENTS_PER_TURN {
                    Some("本轮子 Agent 委派数量已达上限".to_string())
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
                let role_label = if role.is_empty() {
                    "通用执行".to_string()
                } else {
                    role
                };
                let result = run_subagent(
                    app,
                    session_id,
                    workspace,
                    sub_runtime,
                    &worker_tools,
                    subagent_count,
                    &role_label,
                    &task,
                    stop,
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
