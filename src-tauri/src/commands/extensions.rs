use crate::extensions::{self, ExtensionInput, ExtensionItem};
use std::sync::Mutex;
use tauri::{AppHandle, State};

#[derive(Default)]
pub struct ExtensionState {
    pub lock: Mutex<()>,
}

#[tauri::command]
pub fn list_extensions(
    app: AppHandle,
    state: State<'_, ExtensionState>,
    kind: String,
) -> Result<Vec<ExtensionItem>, String> {
    let _guard = state
        .lock
        .lock()
        .map_err(|_| "拓展存储锁异常".to_string())?;
    extensions::list(&app, &kind)
}

#[tauri::command]
pub fn save_extension(
    app: AppHandle,
    state: State<'_, ExtensionState>,
    kind: String,
    input: ExtensionInput,
) -> Result<ExtensionItem, String> {
    let _guard = state
        .lock
        .lock()
        .map_err(|_| "拓展存储锁异常".to_string())?;
    extensions::save(&app, &kind, input)
}

#[tauri::command]
pub fn delete_extension(
    app: AppHandle,
    state: State<'_, ExtensionState>,
    kind: String,
    id: String,
) -> Result<(), String> {
    let _guard = state
        .lock
        .lock()
        .map_err(|_| "拓展存储锁异常".to_string())?;
    extensions::delete(&app, &kind, &id)
}
