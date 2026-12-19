use crate::storage::models::MultiAgentConfig;
use crate::storage::repository::{StoreState, with_store_read, with_store_write};
use tauri::{AppHandle, State};

fn clean_optional(value: Option<String>) -> Option<String> {
    value.and_then(|item| {
        let trimmed = item.trim().to_string();
        if trimmed.is_empty() {
            None
        } else {
            Some(trimmed)
        }
    })
}

fn normalize(mut config: MultiAgentConfig) -> Result<MultiAgentConfig, String> {
    config.sub_agent_model = config.sub_agent_model.trim().to_lowercase();

    if config.sub_agent_model != "follow" && config.sub_agent_model != "custom" {
        return Err("子 Agent 模型模式无效".to_string());
    }

    config.sub_agent_provider_id = clean_optional(config.sub_agent_provider_id);
    config.sub_agent_model_id = clean_optional(config.sub_agent_model_id);
    config.sub_agent_thinking_level = clean_optional(config.sub_agent_thinking_level);

    if config.sub_agent_model == "custom"
        && (config.sub_agent_provider_id.is_none() || config.sub_agent_model_id.is_none())
    {
        return Err("请选择子 Agent 的提供商和模型".to_string());
    }

    Ok(config)
}

#[tauri::command]
pub fn get_multi_agent_config(
    app: AppHandle,
    state: State<'_, StoreState>,
) -> Result<MultiAgentConfig, String> {
    with_store_read(state.inner(), &app, |data| Ok(data.multi_agent.clone()))
}

#[tauri::command]
pub fn save_multi_agent_config(
    app: AppHandle,
    state: State<'_, StoreState>,
    config: MultiAgentConfig,
) -> Result<MultiAgentConfig, String> {
    let normalized = normalize(config)?;

    with_store_write(state.inner(), &app, |data| {
        data.multi_agent = normalized.clone();
        Ok(normalized)
    })
}
