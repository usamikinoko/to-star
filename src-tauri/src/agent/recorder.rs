use crate::agent::models::{
    AgentCallTrace, AgentContextInfo, AgentMessage, AgentSegment, AgentStep, AgentStepAgent,
    AgentToolMeta, AgentUsage,
};
pub use crate::agent::util::{clip_detail, now_ms};
#[derive(Clone)]
pub struct Recorder {
    started_at: u64,
    round_text: String,
    segments: Vec<AgentSegment>,
    think_open: bool,
    think_started_at: u64,
    thinking_ms: u64,
    think_seq: usize,
    tool_seq: usize,
    usage: AgentUsage,
    round_usage: AgentUsage,
    model: String,
    id_prefix: String,
    agent: Option<AgentStepAgent>,
    progress: usize,
    context: Option<AgentContextInfo>,
    calls: Vec<AgentCallTrace>,
}
impl Recorder {
    pub fn new(model: &str) -> Self {
        Self::with_context(model, "", None)
    }
    pub fn for_agent(model: &str, id_prefix: &str, agent: AgentStepAgent) -> Self {
        Self::with_context(model, id_prefix, Some(agent))
    }
    fn with_context(model: &str, id_prefix: &str, agent: Option<AgentStepAgent>) -> Self {
        Self {
            started_at: now_ms(),
            round_text: String::new(),
            segments: Vec::new(),
            think_open: false,
            think_started_at: 0,
            thinking_ms: 0,
            think_seq: 0,
            tool_seq: 0,
            usage: AgentUsage::default(),
            round_usage: AgentUsage::default(),
            model: model.to_string(),
            id_prefix: id_prefix.to_string(),
            agent,
            progress: 0,
            context: None,
            calls: Vec::new(),
        }
    }
    pub fn set_context(&mut self, info: AgentContextInfo) {
        self.context = Some(info);
    }
    pub fn record_call(
        &mut self,
        kind: &str,
        name: &str,
        status: &str,
        started_at: u64,
        duration_ms: u64,
    ) {
        self.calls.push(AgentCallTrace {
            id: format!("{}{}-{}", self.id_prefix, kind, self.calls.len() + 1),
            kind: kind.to_string(),
            name: name.to_string(),
            status: status.to_string(),
            started_at,
            duration_ms,
        });
    }
    pub fn is_sub_agent(&self) -> bool {
        self.agent.is_some()
    }
    fn current_segment_mut(&mut self) -> &mut AgentSegment {
        if self.segments.is_empty() {
            self.segments.push(AgentSegment::default());
        }
        self.segments.last_mut().unwrap()
    }
    fn step_segment_mut(&mut self) -> &mut AgentSegment {
        if self.segments.is_empty() {
            self.segments.push(AgentSegment::default());
            return self.segments.last_mut().unwrap();
        }
        if !self.segments.last().unwrap().text.is_empty() {
            self.segments.push(AgentSegment::default());
        }
        self.segments.last_mut().unwrap()
    }
    pub fn segment_count(&self) -> usize {
        self.segments.len()
    }
    pub fn last_segment(&self) -> Option<AgentSegment> {
        self.segments.last().cloned()
    }
    pub fn step_ids(&self) -> Vec<String> {
        self.segments
            .iter()
            .flat_map(|segment| segment.steps.iter().map(|step| step.id.clone()))
            .collect()
    }
    pub fn step_count(&self) -> usize {
        self.segments
            .iter()
            .map(|segment| segment.steps.len())
            .sum()
    }
    pub fn progress(&self) -> usize {
        self.progress
    }
    fn flush_round_usage(&mut self) {
        self.usage.input = self.usage.input.saturating_add(self.round_usage.input);
        self.usage.output = self.usage.output.saturating_add(self.round_usage.output);
        self.usage.cache_read = self
            .usage
            .cache_read
            .saturating_add(self.round_usage.cache_read);
        self.usage.cache_write = self
            .usage
            .cache_write
            .saturating_add(self.round_usage.cache_write);
        self.usage.reasoning = self
            .usage
            .reasoning
            .saturating_add(self.round_usage.reasoning);
        self.round_usage = AgentUsage::default();
    }
    pub fn reset_round(&mut self) {
        self.flush_round_usage();
        self.round_text.clear();
    }
    pub fn tail_round_text(&self) -> String {
        self.round_text.clone()
    }
    fn open_think(&mut self) {
        if self.think_open {
            return;
        }
        self.think_seq += 1;
        let started_at = now_ms();
        self.think_open = true;
        self.think_started_at = started_at;
        let step = AgentStep {
            id: format!("{}think-{}", self.id_prefix, self.think_seq),
            kind: "think".to_string(),
            title: "思考".to_string(),
            detail: String::new(),
            status: "running".to_string(),
            started_at,
            duration_ms: None,
            tool: None,
            agent: self.agent.clone(),
            delegation_id: None,
        };
        self.step_segment_mut().steps.push(step);
    }
    fn close_think(&mut self, status: &str) -> Option<AgentStep> {
        if !self.think_open {
            return None;
        }
        self.think_open = false;
        let duration = now_ms().saturating_sub(self.think_started_at);
        self.thinking_ms += duration;
        let segment = self.segments.last_mut()?;
        let closed = segment
            .steps
            .iter_mut()
            .rev()
            .find(|step| step.kind == "think" && step.status == "running")
            .map(|step| {
                step.status = status.to_string();
                step.duration_ms = Some(duration);
                step.clone()
            });
        closed
    }
    pub fn current_think_step(&self) -> Option<AgentStep> {
        self.segments
            .last()
            .and_then(|segment| {
                segment
                    .steps
                    .iter()
                    .rev()
                    .find(|step| step.kind == "think" && step.status == "running")
            })
            .cloned()
    }
    pub fn thinking(&mut self, delta: &str) {
        if delta.is_empty() {
            return;
        }

        self.open_think();
        self.progress = self.progress.saturating_add(1);

        if let Some(step) = self
            .current_segment_mut()
            .steps
            .iter_mut()
            .rev()
            .find(|step| step.kind == "think")
        {
            step.detail.push_str(delta);
        }
    }

    pub fn delta(&mut self, delta: &str) -> Option<AgentStep> {
        if delta.is_empty() {
            return None;
        }

        let closed = self.close_think("done");
        self.progress = self.progress.saturating_add(1);
        self.round_text.push_str(delta);
        self.current_segment_mut().text.push_str(delta);
        closed
    }

    pub fn tool_started(&mut self, name: &str, label: &str, args: &serde_json::Value) -> AgentStep {
        self.tool_started_with(name, label, args, None)
    }

    pub fn tool_started_delegated(
        &mut self,
        name: &str,
        label: &str,
        args: &serde_json::Value,
        delegation_id: &str,
    ) -> AgentStep {
        self.tool_started_with(name, label, args, Some(delegation_id.to_string()))
    }

    fn tool_started_with(
        &mut self,
        name: &str,
        label: &str,
        args: &serde_json::Value,
        delegation_id: Option<String>,
    ) -> AgentStep {
        let _ = self.close_think("done");
        self.tool_seq += 1;
        let step = AgentStep {
            id: format!("{}tool-{}", self.id_prefix, self.tool_seq),
            kind: "tool".to_string(),
            title: label.to_string(),
            detail: String::new(),
            status: "running".to_string(),
            started_at: now_ms(),
            duration_ms: None,
            tool: Some(AgentToolMeta {
                name: name.to_string(),
                label: label.to_string(),
                args: args.clone(),
            }),
            agent: self.agent.clone(),
            delegation_id,
        };
        self.step_segment_mut().steps.push(step.clone());
        step
    }

    pub fn tool_finished(&mut self, id: &str, ok: bool, detail: &str) -> Option<AgentStep> {
        for segment in &mut self.segments {
            if let Some(step) = segment
                .steps
                .iter_mut()
                .find(|step| step.id == id && step.kind == "tool")
            {
                step.status = if ok { "done" } else { "error" }.to_string();
                step.detail = clip_detail(detail);
                step.duration_ms = Some(now_ms().saturating_sub(step.started_at));
                return Some(step.clone());
            }
        }

        None
    }

    pub fn merge_usage(&mut self, incoming: &AgentUsage) {
        self.round_usage.input = self.round_usage.input.max(incoming.input);
        self.round_usage.output = self.round_usage.output.max(incoming.output);
        self.round_usage.cache_read = self.round_usage.cache_read.max(incoming.cache_read);
        self.round_usage.cache_write = self.round_usage.cache_write.max(incoming.cache_write);
        self.round_usage.reasoning = self.round_usage.reasoning.max(incoming.reasoning);
    }
    pub fn absorb(&mut self, steps: Vec<AgentStep>, usage: AgentUsage, thinking_ms: u64) {
        self.step_segment_mut().steps.extend(steps);
        self.usage.input = self.usage.input.saturating_add(usage.input);
        self.usage.output = self.usage.output.saturating_add(usage.output);
        self.usage.cache_read = self.usage.cache_read.saturating_add(usage.cache_read);
        self.usage.cache_write = self.usage.cache_write.saturating_add(usage.cache_write);
        self.usage.reasoning = self.usage.reasoning.saturating_add(usage.reasoning);
        self.thinking_ms = self.thinking_ms.saturating_add(thinking_ms);
    }
    pub fn is_empty(&self) -> bool {
        let has_steps = self.segments.iter().any(|segment| {
            segment
                .steps
                .iter()
                .any(|step| step.kind == "tool" || !step.detail.trim().is_empty())
        });
        let has_text = self
            .segments
            .iter()
            .any(|segment| !segment.text.trim().is_empty());
        !has_steps && !has_text
    }
    fn mark_failed_step(&mut self) {
        for segment in self.segments.iter_mut().rev() {
            if let Some(step) = segment
                .steps
                .iter_mut()
                .rev()
                .find(|step| step.status == "running")
            {
                step.status = "error".to_string();
                return;
            }
        }
    }
    pub fn finish(mut self, stopped: bool, failed: bool) -> AgentMessage {
        self.flush_round_usage();
        if self.think_open {
            let status = if stopped {
                "aborted"
            } else if failed {
                "error"
            } else {
                "done"
            };
            let _ = self.close_think(status);
        } else if failed {
            self.mark_failed_step();
        }
        for segment in &mut self.segments {
            for step in &mut segment.steps {
                if step.kind == "tool" && step.status == "running" {
                    step.status = if stopped {
                        "aborted".to_string()
                    } else {
                        "error".to_string()
                    };
                    step.duration_ms = Some(now_ms().saturating_sub(step.started_at));
                }
            }
        }
        let finished_at = now_ms();
        self.usage.total_tokens =
            self.usage.input + self.usage.output + self.usage.cache_read + self.usage.cache_write;
        let mut clean_segments: Vec<AgentSegment> = Vec::new();
        for mut segment in self.segments {
            segment
                .steps
                .retain(|step| step.kind == "tool" || !step.detail.trim().is_empty());
            let text = segment.text.trim().to_string();
            if segment.steps.is_empty() && text.is_empty() {
                continue;
            }
            clean_segments.push(AgentSegment {
                text,
                steps: segment.steps,
            });
        }
        let steps: Vec<AgentStep> = clean_segments
            .iter()
            .flat_map(|segment| segment.steps.iter().cloned())
            .collect();
        let text = clean_segments
            .iter()
            .rev()
            .find(|segment| !segment.text.is_empty())
            .map(|segment| segment.text.clone())
            .unwrap_or_default();
        AgentMessage {
            role: "assistant".to_string(),
            text,
            steps: if steps.is_empty() { None } else { Some(steps) },
            segments: if clean_segments.is_empty() {
                None
            } else {
                Some(clean_segments)
            },
            usage: Some(self.usage),
            started_at: Some(self.started_at),
            finished_at: Some(finished_at),
            duration_ms: Some(finished_at.saturating_sub(self.started_at)),
            thinking_ms: Some(self.thinking_ms),
            model: Some(self.model),
            stopped,
            context: self.context,
            trace: if self.calls.is_empty() {
                None
            } else {
                Some(self.calls)
            },
        }
    }
}
