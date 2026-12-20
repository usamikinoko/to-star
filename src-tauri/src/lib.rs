mod agent;
mod commands;
mod extensions;
mod logging;
mod providers;
mod shortcuts;
mod storage;

use agent::security::ApprovalState;
use agent::state::GenerationState;
use commands::extensions::ExtensionState;
use storage::repository::StoreState;

pub fn run() {
    tauri::Builder::default()
        .manage(StoreState::default())
        .manage(GenerationState::default())
        .manage(ApprovalState::default())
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
            commands::logging::export_logs,
            commands::agent::create_session,
            commands::agent::list_sessions,
            commands::agent::search_sessions,
            commands::agent::get_session,
            commands::agent::delete_session,
            commands::agent::reveal_session,
            commands::agent::rename_session,
            commands::agent::set_session_archived,
            commands::agent::export_session,
            commands::agent::import_session,
            commands::agent::undo_session_turn,
            commands::agent::stop_generation,
            commands::agent::send_message,
            commands::backup::create_backup,
            commands::backup::backup_overview,
            commands::backup::inspect_backup,
            commands::backup::restore_backup,
            commands::preferences::get_ui_preferences,
            commands::preferences::save_ui_preferences,
            commands::preferences::get_appearance_config,
            commands::preferences::save_appearance_config,
            commands::preferences::get_observability_config,
            commands::preferences::save_observability_config,
            commands::extensions::list_extensions,
            commands::extensions::save_extension,
            commands::extensions::delete_extension,
            commands::app::open_repository,
            commands::app::open_devtools,
            commands::clipboard::clipboard_write,
            commands::clipboard::clipboard_read,
            commands::multi_agent::get_multi_agent_config,
            commands::multi_agent::save_multi_agent_config,
            commands::context::get_context_config,
            commands::context::save_context_config,
            commands::security::get_tool_security_config,
            commands::security::save_tool_security_config,
            commands::security::save_workspace_policy,
            commands::security::resolve_approval,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
