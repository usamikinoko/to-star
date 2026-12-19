use crate::agent::models::{AgentMessage, AgentStep, AgentUsage};
use std::time::{SystemTime, UNIX_EPOCH};

pub fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_millis() as u64)
        .unwrap_or_default()
}

pub struct Recorder {
    started_at: u64,
    text: String,
    steps: Vec<AgentStep>,
    think_open: bool,
    think_started_at: u64,
    thinking_ms: u64,
    usage: AgentUsage,
    model: String,
}

impl Recorder {
    pub fn new(model: &str) -> Self {
        let started_at = now_ms();
        let steps = vec![AgentStep {
            id: "think-1".to_string(),
            kind: "think".to_string(),
            title: "思考".to_string(),
            detail: String::new(),
            status: "running".to_string(),
            started_at,
            duration_ms: None,
        }];

        Self {
            started_at,
            text: String::new(),
            steps,
            think_open: true,
            think_started_at: started_at,
            thinking_ms: 0,
            usage: AgentUsage::default(),
            model: model.to_string(),
        }
    }

    fn close_think(&mut self, status: &str) {
        if !self.think_open {
            return;
        }

        self.think_open = false;
        let duration = now_ms().saturating_sub(self.think_started_at);
        self.thinking_ms += duration;

        if let Some(step) = self.steps.first_mut() {
            step.status = status.to_string();
            step.duration_ms = Some(duration);

            if step.detail.trim().is_empty() && status == "aborted" {
                step.detail = "本轮提前结束，没有拿到结果".to_string();
            }
        }
    }

    pub fn thinking(&mut self, delta: &str) {
        if delta.is_empty() {
            return;
        }

        if let Some(step) = self.steps.first_mut() {
            step.detail.push_str(delta);
        }
    }

    pub fn delta(&mut self, delta: &str) {
        if delta.is_empty() {
            return;
        }

        if self.think_open {
            self.close_think("done");
        }

        self.text.push_str(delta);
    }

    pub fn merge_usage(&mut self, incoming: &AgentUsage) {
        self.usage.input = self.usage.input.max(incoming.input);
        self.usage.output = self.usage.output.max(incoming.output);
        self.usage.cache_read = self.usage.cache_read.max(incoming.cache_read);
        self.usage.cache_write = self.usage.cache_write.max(incoming.cache_write);
        self.usage.reasoning = self.usage.reasoning.max(incoming.reasoning);
    }

    pub fn is_empty(&self) -> bool {
        let has_thinking = self
            .steps
            .first()
            .map(|step| !step.detail.trim().is_empty())
            .unwrap_or(false);
        self.text.trim().is_empty() && !has_thinking
    }

    pub fn finish(mut self, stopped: bool, failed: bool) -> AgentMessage {
        if self.think_open {
            let status = if stopped {
                "aborted"
            } else if failed {
                "error"
            } else {
                "done"
            };
            self.close_think(status);
        } else if failed {
            if let Some(step) = self.steps.first_mut() {
                step.status = "error".to_string();
            }
        } else if stopped {
            if let Some(step) = self.steps.first_mut() {
                step.status = "aborted".to_string();
            }
        }

        let finished_at = now_ms();
        self.usage.total_tokens =
            self.usage.input + self.usage.output + self.usage.cache_read + self.usage.cache_write;
        let steps: Vec<AgentStep> = self
            .steps
            .into_iter()
            .filter(|step| !step.detail.trim().is_empty())
            .collect();

        AgentMessage {
            role: "assistant".to_string(),
            text: self.text.trim().to_string(),
            steps: if steps.is_empty() { None } else { Some(steps) },
            usage: Some(self.usage),
            started_at: Some(self.started_at),
            finished_at: Some(finished_at),
            duration_ms: Some(finished_at.saturating_sub(self.started_at)),
            thinking_ms: Some(self.thinking_ms),
            model: Some(self.model),
            stopped,
        }
    }
}
