use crate::storage::models::ContextConfig;
use crate::storage::repository::{StoreState, with_store_read, with_store_write};
use tauri::{AppHandle, State};

fn normalize(mut config: ContextConfig) -> Result<ContextConfig, String> {
    config.trim_strategy = config.trim_strategy.trim().to_lowercase();

    if config.trim_strategy != "summary" && config.trim_strategy != "recent" {
        return Err("上下文裁剪策略无效".to_string());
    }

    if config.budget_tokens > 0 {
        config.budget_tokens = config.budget_tokens.clamp(1_024, 1_000_000);
    }

    if config.max_output_tokens > 0 {
        config.max_output_tokens = config.max_output_tokens.clamp(64, 131_072);
    }

    Ok(config)
}

#[tauri::command]
pub fn get_context_config(
    app: AppHandle,
    state: State<'_, StoreState>,
) -> Result<ContextConfig, String> {
    with_store_read(state.inner(), &app, |data| normalize(data.context.clone()))
}

#[tauri::command]
pub fn save_context_config(
    app: AppHandle,
    state: State<'_, StoreState>,
    config: ContextConfig,
) -> Result<ContextConfig, String> {
    let normalized = normalize(config)?;

    with_store_write(state.inner(), &app, |data| {
        data.context = normalized.clone();
        Ok(normalized)
    })
}
