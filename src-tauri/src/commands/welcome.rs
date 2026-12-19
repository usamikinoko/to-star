use crate::storage::models::WelcomeSelection;
use crate::storage::repository::{StoreState, with_store_read, with_store_write};
use tauri::{AppHandle, State};

#[tauri::command]
pub fn get_welcome_selection(
    app: AppHandle,
    state: State<'_, StoreState>,
) -> Result<WelcomeSelection, String> {
    with_store_read(state.inner(), &app, |data| {
        Ok(data.welcome_selection.clone())
    })
}

#[tauri::command]
pub fn save_welcome_selection(
    app: AppHandle,
    state: State<'_, StoreState>,
    selection: WelcomeSelection,
) -> Result<(), String> {
    with_store_write(state.inner(), &app, |data| {
        data.welcome_selection = selection;
        Ok(())
    })
}
