use crate::agent::models::AgentUsage;
use crate::agent::security::ApprovalState;
use crate::agent::subagent::{SubAgentOutcome, SubAgentRuntime, run_subagent};
use crate::agent::tools::web::WebSearchState;
use crate::storage::models::ToolPolicy;
use futures_util::future::BoxFuture;
use futures_util::stream::{FuturesUnordered, StreamExt};
use serde_json::Value;
use tauri::AppHandle;
use tokio::sync::watch;

const MAX_PARALLEL_SUBAGENTS: usize = 4;

pub struct DelegateSpec {
    pub call_id: String,
    pub agent_id: String,
    pub index: usize,
    pub role: String,
    pub task: String,
    pub key: Option<String>,
    pub depends_on: Vec<String>,
    pub max_steps: usize,
    pub invalid: Option<String>,
}

fn failure(text: String) -> SubAgentOutcome {
    SubAgentOutcome {
        stopped: false,
        error: Some(text),
        text: String::new(),
        steps: Vec::new(),
        usage: AgentUsage::default(),
        thinking_ms: 0,
    }
}

fn stopped_outcome() -> SubAgentOutcome {
    SubAgentOutcome {
        stopped: true,
        error: None,
        text: String::new(),
        steps: Vec::new(),
        usage: AgentUsage::default(),
        thinking_ms: 0,
    }
}

fn lookup(specs: &[DelegateSpec], target: &str) -> Option<usize> {
    let needle = target.trim();

    if needle.is_empty() {
        return None;
    }

    specs.iter().position(|spec| {
        spec.agent_id.eq_ignore_ascii_case(needle)
            || spec.call_id == needle
            || spec
                .key
                .as_deref()
                .map(|key| key.eq_ignore_ascii_case(needle))
                .unwrap_or(false)
            || spec.role.eq_ignore_ascii_case(needle)
    })
}

pub async fn run_delegations(
    app: &AppHandle,
    session_id: &str,
    workspace: &str,
    runtime: &SubAgentRuntime,
    specs: &[DelegateSpec],
    stop: &mut watch::Receiver<bool>,
    search_state: &WebSearchState,
    policy: &ToolPolicy,
    approvals: &ApprovalState,
) -> Vec<SubAgentOutcome> {
    let count = specs.len();
    let mut outcomes: Vec<Option<SubAgentOutcome>> = (0..count).map(|_| None).collect();
    let mut deps: Vec<Vec<usize>> = vec![Vec::new(); count];
    let mut pending: Vec<usize> = Vec::new();

    for (index, spec) in specs.iter().enumerate() {
        if let Some(reason) = &spec.invalid {
            outcomes[index] = Some(failure(reason.clone()));
            continue;
        }

        let mut resolved = Vec::new();
        let mut invalid_reason: Option<String> = None;

        for target in &spec.depends_on {
            match lookup(specs, target) {
                Some(dep) if dep != index => resolved.push(dep),
                Some(_) => invalid_reason = Some("子 Agent 不能依赖自身".to_string()),
                None => invalid_reason = Some(format!("依赖的子 Agent 不存在：{target}")),
            }
        }

        if let Some(reason) = invalid_reason {
            outcomes[index] = Some(failure(reason));
        } else {
            deps[index] = resolved;
            pending.push(index);
        }
    }

    let mut running: FuturesUnordered<BoxFuture<'_, (usize, SubAgentOutcome)>> =
        FuturesUnordered::new();

    loop {
        let mut changed = false;
        let mut cursor = 0;

        while cursor < pending.len() {
            let index = pending[cursor];
            let ready = deps[index].iter().all(|dep| outcomes[*dep].is_some());

            if !ready {
                cursor += 1;
                continue;
            }

            let failed_dep = deps[index]
                .iter()
                .find(|dep| {
                    outcomes[**dep]
                        .as_ref()
                        .is_some_and(|item| item.error.is_some() || item.stopped)
                })
                .copied();

            if let Some(dep) = failed_dep {
                let reason = if outcomes[dep].as_ref().is_some_and(|item| item.stopped) {
                    format!("依赖的子 Agent 已停止：{}", specs[dep].agent_id)
                } else {
                    format!("依赖的子 Agent 执行失败：{}", specs[dep].agent_id)
                };
                outcomes[index] = Some(failure(reason));
                pending.remove(cursor);
                changed = true;
                continue;
            }

            if *stop.borrow() {
                outcomes[index] = Some(stopped_outcome());
                pending.remove(cursor);
                changed = true;
                continue;
            }

            if running.len() >= MAX_PARALLEL_SUBAGENTS {
                cursor += 1;
                continue;
            }

            let spec = &specs[index];
            let agent_index = spec.index;
            let role = spec.role.clone();
            let task = spec.task.clone();
            let max_steps = spec.max_steps;
            let mut local_stop = stop.clone();
            let future = async move {
                let outcome = run_subagent(
                    app,
                    session_id,
                    workspace,
                    runtime,
                    agent_index,
                    &role,
                    &task,
                    max_steps,
                    &mut local_stop,
                    search_state,
                    policy,
                    approvals,
                )
                .await;
                (index, outcome)
            };
            running.push(Box::pin(future));
            pending.remove(cursor);
            changed = true;
        }

        if let Some((index, outcome)) = running.next().await {
            outcomes[index] = Some(outcome);
            continue;
        }

        if pending.is_empty() {
            break;
        }

        if !changed {
            for index in pending.drain(..) {
                outcomes[index] = Some(failure("存在循环依赖或无法解析的依赖".to_string()));
            }
            break;
        }
    }

    outcomes
        .into_iter()
        .map(|item| item.unwrap_or_else(|| failure("子 Agent 未执行".to_string())))
        .collect()
}

pub fn text_arg(args: &Value, key: &str) -> String {
    args.get(key)
        .and_then(Value::as_str)
        .unwrap_or("")
        .trim()
        .to_string()
}

pub fn key_arg(args: &Value) -> Option<String> {
    let value = text_arg(args, "id");
    if value.is_empty() {
        None
    } else {
        Some(value.chars().take(40).collect())
    }
}

pub fn depends_on_arg(args: &Value) -> Vec<String> {
    args.get("depends_on")
        .and_then(Value::as_array)
        .map(|items| {
            items
                .iter()
                .filter_map(Value::as_str)
                .map(|item| item.trim().to_string())
                .filter(|item| !item.is_empty())
                .take(8)
                .collect()
        })
        .unwrap_or_default()
}
