use crate::logging::write_log;
use tauri::AppHandle;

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
