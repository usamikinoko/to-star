use crate::storage::models::{AppearanceConfig, ObservabilityConfig, UiPreferences};
use crate::storage::repository::{StoreState, with_store_read, with_store_write};
use tauri::{AppHandle, State};

fn normalize_appearance(mut config: AppearanceConfig) -> Result<AppearanceConfig, String> {
    config.theme = config.theme.trim().to_lowercase();

    if !matches!(config.theme.as_str(), "light" | "dark" | "system") {
        return Err("外观主题无效".to_string());
    }

    Ok(config)
}

fn clamp_price(value: f64) -> f64 {
    if !value.is_finite() {
        return 0.0;
    }

    value.clamp(0.0, 10_000.0)
}

fn normalize_observability(mut config: ObservabilityConfig) -> Result<ObservabilityConfig, String> {
    config.input_per_million = clamp_price(config.input_per_million);
    config.output_per_million = clamp_price(config.output_per_million);
    config.cache_read_per_million = clamp_price(config.cache_read_per_million);
    config.cache_write_per_million = clamp_price(config.cache_write_per_million);
    config.currency = config.currency.trim().to_uppercase();

    if !matches!(config.currency.as_str(), "USD" | "CNY") {
        return Err("成本货币无效".to_string());
    }

    Ok(config)
}

#[tauri::command]
pub fn get_ui_preferences(
    app: AppHandle,
    state: State<'_, StoreState>,
) -> Result<UiPreferences, String> {
    with_store_read(state.inner(), &app, |data| Ok(data.ui.clone()))
}

#[tauri::command]
pub fn save_ui_preferences(
    app: AppHandle,
    state: State<'_, StoreState>,
    config: UiPreferences,
) -> Result<UiPreferences, String> {
    with_store_write(state.inner(), &app, |data| {
        data.ui = config.clone();
        Ok(config)
    })
}

#[tauri::command]
pub fn get_appearance_config(
    app: AppHandle,
    state: State<'_, StoreState>,
) -> Result<AppearanceConfig, String> {
    with_store_read(state.inner(), &app, |data| {
        normalize_appearance(data.appearance.clone())
    })
}

#[tauri::command]
pub fn save_appearance_config(
    app: AppHandle,
    state: State<'_, StoreState>,
    config: AppearanceConfig,
) -> Result<AppearanceConfig, String> {
    let normalized = normalize_appearance(config)?;

    with_store_write(state.inner(), &app, |data| {
        data.appearance = normalized.clone();
        Ok(normalized)
    })
}

#[tauri::command]
pub fn get_observability_config(
    app: AppHandle,
    state: State<'_, StoreState>,
) -> Result<ObservabilityConfig, String> {
    with_store_read(state.inner(), &app, |data| {
        normalize_observability(data.observability.clone())
    })
}

#[tauri::command]
pub fn save_observability_config(
    app: AppHandle,
    state: State<'_, StoreState>,
    config: ObservabilityConfig,
) -> Result<ObservabilityConfig, String> {
    let normalized = normalize_observability(config)?;

    with_store_write(state.inner(), &app, |data| {
        data.observability = normalized.clone();
        Ok(normalized)
    })
}
