use crate::providers::capabilities::apply_thinking_levels;
use crate::providers::remote;
use crate::providers::validation::normalize_provider_input;
use crate::storage::models::{
    FetchModelsInput, ProviderConfig, ProviderInput, RemoteModel, TestModelInput, TestModelResult,
};
use crate::storage::repository::{StoreState, with_store_read, with_store_write};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, State};

fn now_seconds() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_secs())
        .unwrap_or_default()
}

#[tauri::command]
pub fn list_providers(
    app: AppHandle,
    state: State<'_, StoreState>,
) -> Result<Vec<ProviderConfig>, String> {
    with_store_read(state.inner(), &app, |data| {
        Ok(data
            .providers
            .iter()
            .cloned()
            .map(|mut provider| {
                for model in &mut provider.models {
                    apply_thinking_levels(provider.protocol, &model.id, &mut model.thinking_levels);
                }
                provider
            })
            .collect())
    })
}

#[tauri::command]
pub fn create_provider(
    app: AppHandle,
    state: State<'_, StoreState>,
    input: ProviderInput,
) -> Result<ProviderConfig, String> {
    let normalized = normalize_provider_input(input)?;

    with_store_write(state.inner(), &app, |data| {
        if data
            .providers
            .iter()
            .any(|provider| provider.id == normalized.id)
        {
            return Err(format!("Provider ID 已存在：{}", normalized.id));
        }

        let now = now_seconds();
        let provider = ProviderConfig {
            id: normalized.id,
            name: normalized.name,
            protocol: normalized.protocol,
            base_url: normalized.base_url,
            api_key: normalized.api_key,
            models: normalized.models,
            created_at: now,
            updated_at: now,
        };
        data.providers.push(provider.clone());
        Ok(provider)
    })
}

#[tauri::command]
pub fn update_provider(
    app: AppHandle,
    state: State<'_, StoreState>,
    id: String,
    input: ProviderInput,
) -> Result<ProviderConfig, String> {
    let normalized = normalize_provider_input(input)?;

    if normalized.id != id {
        return Err("Provider ID 不可修改".to_string());
    }

    with_store_write(state.inner(), &app, |data| {
        let index = data
            .providers
            .iter()
            .position(|provider| provider.id == id)
            .ok_or_else(|| format!("未找到提供商：{id}"))?;
        let created_at = data.providers[index].created_at;
        let provider = ProviderConfig {
            id: normalized.id,
            name: normalized.name,
            protocol: normalized.protocol,
            base_url: normalized.base_url,
            api_key: normalized.api_key,
            models: normalized.models,
            created_at,
            updated_at: now_seconds(),
        };
        data.providers[index] = provider.clone();
        Ok(provider)
    })
}

#[tauri::command]
pub fn delete_provider(
    app: AppHandle,
    state: State<'_, StoreState>,
    id: String,
) -> Result<(), String> {
    with_store_write(state.inner(), &app, |data| {
        let previous_count = data.providers.len();
        data.providers.retain(|provider| provider.id != id);

        if data.providers.len() == previous_count {
            return Err(format!("未找到提供商：{id}"));
        }

        Ok(())
    })
}

#[tauri::command]
pub async fn fetch_available_models(request: FetchModelsInput) -> Result<Vec<RemoteModel>, String> {
    remote::fetch_models(request).await
}

#[tauri::command]
pub async fn test_provider_model(request: TestModelInput) -> Result<TestModelResult, String> {
    remote::test_model(request).await
}
