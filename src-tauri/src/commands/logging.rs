use crate::logging::export::LogExportResult;
use crate::logging::{export as export_logging, write_log};
use crate::storage::repository::{StoreState, with_store_read};
use tauri::{AppHandle, State};

#[tauri::command]
pub fn append_log(
    app: AppHandle,
    level: String,
    scope: String,
    message: String,
) -> Result<(), String> {
    let normalized = match level.as_str() {
        "debug" => "debug",
        "info" => "info",
        "warn" => "warn",
        "error" => "error",
        _ => "info",
    };
    write_log(&app, normalized, &scope, &message)
}

#[tauri::command]
pub fn export_logs(
    app: AppHandle,
    state: State<'_, StoreState>,
) -> Result<LogExportResult, String> {
    let keys = with_store_read(state.inner(), &app, |data| {
        Ok(data
            .providers
            .iter()
            .map(|provider| provider.api_key.clone())
            .filter(|key| !key.trim().is_empty())
            .collect::<Vec<String>>())
    })?;
    export_logging::export_logs(&app, &keys)
}
