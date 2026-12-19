use crate::shortcuts::validation::validate_bindings;
use crate::storage::models::ShortcutBindingRecord;
use crate::storage::repository::{StoreState, with_store_read, with_store_write};
use tauri::{AppHandle, State};

#[tauri::command]
pub fn get_shortcut_bindings(
    app: AppHandle,
    state: State<'_, StoreState>,
) -> Result<Vec<ShortcutBindingRecord>, String> {
    with_store_read(state.inner(), &app, |data| {
        Ok(data
            .shortcuts
            .iter()
            .map(|(id, combo)| ShortcutBindingRecord {
                id: id.clone(),
                combo: combo.clone(),
            })
            .collect())
    })
}

#[tauri::command]
pub fn save_shortcut_bindings(
    app: AppHandle,
    state: State<'_, StoreState>,
    bindings: Vec<ShortcutBindingRecord>,
) -> Result<(), String> {
    let normalized = validate_bindings(&bindings)?;

    with_store_write(state.inner(), &app, |data| {
        data.shortcuts = normalized.into_iter().collect();
        Ok(())
    })
}
