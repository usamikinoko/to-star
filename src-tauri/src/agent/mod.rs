pub mod events;
pub mod memory;
pub mod models;
pub mod orchestrator;
pub mod protocol;
pub mod recorder;
pub mod retry;
pub mod state;
pub mod store;
pub mod subagent;
pub mod system;
pub mod tools;

pub const MAX_AGENT_STEPS: usize = 40;
pub const MAX_SUBAGENT_STEPS: usize = 16;
pub const MAX_TOOL_CALLS_PER_ROUND: usize = 8;
