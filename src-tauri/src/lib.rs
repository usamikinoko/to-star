mod agent;
mod commands;
mod extensions;
mod logging;
mod providers;
mod shortcuts;
mod storage;

use agent::state::GenerationState;
use commands::extensions::ExtensionState;
use storage::repository::StoreState;

pub fn run() {
    tauri::Builder::default()
        .manage(StoreState::default())
        .manage(GenerationState::default())
        .manage(ExtensionState::default())
        .invoke_handler(tauri::generate_handler![
            commands::shortcuts::get_shortcut_bindings,
            commands::shortcuts::save_shortcut_bindings,
            commands::providers::list_providers,
            commands::providers::create_provider,
            commands::providers::update_provider,
            commands::providers::delete_provider,
            commands::providers::fetch_available_models,
            commands::providers::test_provider_model,
            commands::welcome::get_welcome_selection,
            commands::welcome::save_welcome_selection,
            commands::logging::append_log,
            commands::agent::create_session,
            commands::agent::list_sessions,
            commands::agent::search_sessions,
            commands::agent::get_session,
            commands::agent::delete_session,
            commands::agent::reveal_session,
            commands::agent::rename_session,
            commands::agent::undo_session_turn,
            commands::agent::stop_generation,
            commands::agent::send_message,
            commands::extensions::list_extensions,
            commands::extensions::save_extension,
            commands::extensions::delete_extension,
            commands::app::open_repository,
            commands::app::open_devtools,
            commands::clipboard::clipboard_write,
            commands::clipboard::clipboard_read,
            commands::multi_agent::get_multi_agent_config,
            commands::multi_agent::save_multi_agent_config,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
