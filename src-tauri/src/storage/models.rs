use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ShortcutBindingRecord {
    pub id: String,
    pub combo: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum ApiProtocol {
    #[serde(rename = "openai-chat-completions")]
    OpenAiChatCompletions,
    #[serde(rename = "openai-response")]
    OpenAiResponse,
    #[serde(rename = "anthropic-messages")]
    AnthropicMessages,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelConfig {
    pub id: String,
    pub display_name: String,
    pub context_window: u64,
    pub max_output_tokens: u64,
    #[serde(default)]
    pub thinking_levels: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProviderConfig {
    pub id: String,
    pub name: String,
    pub protocol: ApiProtocol,
    pub base_url: String,
    pub api_key: String,
    pub models: Vec<ModelConfig>,
    #[serde(default)]
    pub created_at: u64,
    #[serde(default)]
    pub updated_at: u64,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProviderInput {
    pub id: String,
    pub name: String,
    pub protocol: ApiProtocol,
    pub base_url: String,
    pub api_key: String,
    #[serde(default)]
    pub models: Vec<ModelConfig>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FetchModelsInput {
    pub protocol: ApiProtocol,
    pub base_url: String,
    pub api_key: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TestModelInput {
    pub protocol: ApiProtocol,
    pub base_url: String,
    pub api_key: String,
    pub model_id: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RemoteModel {
    pub id: String,
    pub display_name: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TestModelResult {
    pub model_id: String,
    pub latency_ms: u64,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WelcomeSelection {
    #[serde(default)]
    pub provider_id: Option<String>,
    #[serde(default)]
    pub model_id: Option<String>,
    #[serde(default)]
    pub thinking_level: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MultiAgentConfig {
    #[serde(default = "default_enabled")]
    pub enabled: bool,
    #[serde(default = "default_sub_agent_mode")]
    pub sub_agent_model: String,
    #[serde(default)]
    pub sub_agent_provider_id: Option<String>,
    #[serde(default)]
    pub sub_agent_model_id: Option<String>,
    #[serde(default)]
    pub sub_agent_thinking_level: Option<String>,
}

fn default_enabled() -> bool {
    true
}

fn default_sub_agent_mode() -> String {
    "follow".to_string()
}

impl Default for MultiAgentConfig {
    fn default() -> Self {
        Self {
            enabled: true,
            sub_agent_model: default_sub_agent_mode(),
            sub_agent_provider_id: None,
            sub_agent_model_id: None,
            sub_agent_thinking_level: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContextConfig {
    #[serde(default)]
    pub budget_tokens: u64,
    #[serde(default = "default_trim_strategy")]
    pub trim_strategy: String,
    #[serde(default)]
    pub max_output_tokens: u64,
    #[serde(default = "default_confirm_danger")]
    pub prompt_cache: bool,
}

fn default_trim_strategy() -> String {
    "summary".to_string()
}

impl Default for ContextConfig {
    fn default() -> Self {
        Self {
            budget_tokens: 0,
            trim_strategy: default_trim_strategy(),
            max_output_tokens: 0,
            prompt_cache: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceOverride {
    #[serde(default = "default_file_mode")]
    pub file_mode: String,
    #[serde(default = "default_shell_mode")]
    pub shell_mode: String,
    #[serde(default = "default_confirm_danger")]
    pub confirm_danger: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ToolPolicy {
    #[serde(default = "default_file_mode")]
    pub file_mode: String,
    #[serde(default = "default_shell_mode")]
    pub shell_mode: String,
    #[serde(default = "default_confirm_danger")]
    pub confirm_danger: bool,
    #[serde(default)]
    pub command_allowlist: Vec<String>,
    #[serde(default = "default_command_denylist")]
    pub command_denylist: Vec<String>,
}

fn default_file_mode() -> String {
    "write".to_string()
}

fn default_shell_mode() -> String {
    "ask".to_string()
}

fn default_confirm_danger() -> bool {
    true
}

fn default_command_denylist() -> Vec<String> {
    [
        "shutdown",
        "restart-computer",
        "stop-computer",
        "format-volume",
        "clear-disk",
    ]
    .iter()
    .map(|item| item.to_string())
    .collect()
}

impl Default for WorkspaceOverride {
    fn default() -> Self {
        Self {
            file_mode: default_file_mode(),
            shell_mode: default_shell_mode(),
            confirm_danger: default_confirm_danger(),
        }
    }
}

impl Default for ToolPolicy {
    fn default() -> Self {
        Self {
            file_mode: default_file_mode(),
            shell_mode: default_shell_mode(),
            confirm_danger: default_confirm_danger(),
            command_allowlist: Vec::new(),
            command_denylist: default_command_denylist(),
        }
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ToolSecurityConfig {
    #[serde(default)]
    pub global: ToolPolicy,
    #[serde(default)]
    pub workspaces: HashMap<String, WorkspaceOverride>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UiPreferences {
    #[serde(default = "default_enabled")]
    pub show_usage_footer: bool,
    #[serde(default = "default_enabled")]
    pub show_context_meter: bool,
    #[serde(default = "default_enabled")]
    pub enter_to_send: bool,
}

impl Default for UiPreferences {
    fn default() -> Self {
        Self {
            show_usage_footer: true,
            show_context_meter: true,
            enter_to_send: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppearanceConfig {
    #[serde(default = "default_theme")]
    pub theme: String,
}

fn default_theme() -> String {
    "light".to_string()
}

impl Default for AppearanceConfig {
    fn default() -> Self {
        Self {
            theme: default_theme(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ObservabilityConfig {
    #[serde(default = "default_input_price")]
    pub input_per_million: f64,
    #[serde(default = "default_output_price")]
    pub output_per_million: f64,
    #[serde(default = "default_cache_read_price")]
    pub cache_read_per_million: f64,
    #[serde(default = "default_cache_write_price")]
    pub cache_write_per_million: f64,
    #[serde(default = "default_currency")]
    pub currency: String,
}

fn default_input_price() -> f64 {
    0.27
}

fn default_output_price() -> f64 {
    1.1
}

fn default_cache_read_price() -> f64 {
    0.07
}

fn default_cache_write_price() -> f64 {
    0.27
}

fn default_currency() -> String {
    "USD".to_string()
}

impl Default for ObservabilityConfig {
    fn default() -> Self {
        Self {
            input_per_million: default_input_price(),
            output_per_million: default_output_price(),
            cache_read_per_million: default_cache_read_price(),
            cache_write_per_million: default_cache_write_price(),
            currency: default_currency(),
        }
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct AppData {
    #[serde(default)]
    pub shortcuts: HashMap<String, String>,
    #[serde(default)]
    pub providers: Vec<ProviderConfig>,
    #[serde(default)]
    pub welcome_selection: WelcomeSelection,
    #[serde(default)]
    pub multi_agent: MultiAgentConfig,
    #[serde(default)]
    pub context: ContextConfig,
    #[serde(default)]
    pub security: ToolSecurityConfig,
    #[serde(default)]
    pub ui: UiPreferences,
    #[serde(default)]
    pub appearance: AppearanceConfig,
    #[serde(default)]
    pub observability: ObservabilityConfig,
}
