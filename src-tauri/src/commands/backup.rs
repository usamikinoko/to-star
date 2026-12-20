use crate::agent::store;
use crate::agent::util::now_ms;
use crate::extensions;
use crate::storage::backup::{
    BACKUP_FORMAT, BACKUP_VERSION, BackupBundle, BackupCreateResult, BackupInspection,
    inspect_bundle, parse_backup,
};
use crate::storage::models::AppData;
use crate::storage::repository::{StoreState, with_store_read, with_store_write};
use std::collections::HashMap;
use std::fs;
use tauri::{AppHandle, Manager, State};

const EXTENSION_KINDS: [&str; 4] = ["skill", "tool", "prompt", "mcp"];

fn collect_extensions(
    app: &AppHandle,
) -> Result<HashMap<String, Vec<extensions::ExtensionItem>>, String> {
    let mut map = HashMap::new();

    for kind in EXTENSION_KINDS {
        let items = extensions::list(app, kind).unwrap_or_default();
        map.insert(kind.to_string(), items);
    }

    Ok(map)
}

fn build_bundle(app: &AppHandle, state: &StoreState) -> Result<BackupBundle, String> {
    let data: AppData = with_store_read(state, app, |stored| Ok(stored.clone()))?;
    let summaries = store::list_sessions(app)?;
    let mut sessions = Vec::new();

    for summary in summaries {
        if let Ok(session) = store::get_session(app, &summary.id) {
            sessions.push(session);
        }
    }

    Ok(BackupBundle {
        format: BACKUP_FORMAT.to_string(),
        version: BACKUP_VERSION,
        created_at: now_ms(),
        data,
        sessions,
        extensions: collect_extensions(app)?,
    })
}

#[tauri::command]
pub fn backup_overview(
    app: AppHandle,
    state: State<'_, StoreState>,
) -> Result<BackupInspection, String> {
    let bundle = build_bundle(&app, state.inner())?;
    Ok(inspect_bundle(&bundle, false))
}

#[tauri::command]
pub fn create_backup(
    app: AppHandle,
    state: State<'_, StoreState>,
) -> Result<BackupCreateResult, String> {
    let bundle = build_bundle(&app, state.inner())?;
    let inspection = inspect_bundle(&bundle, false);
    let content = serde_json::to_string_pretty(&bundle)
        .map_err(|error| format!("序列化备份失败：{error}"))?;
    let filename = format!("to-star-backup-{}.json", now_ms());
    let directory = app
        .path()
        .app_data_dir()
        .map_err(|error| format!("无法获取数据目录：{error}"))?
        .join("backups");
    fs::create_dir_all(&directory).map_err(|error| format!("创建备份目录失败：{error}"))?;
    let path = directory.join(&filename);
    fs::write(&path, &content).map_err(|error| format!("写入备份文件失败：{error}"))?;

    Ok(BackupCreateResult {
        filename,
        path: path.to_string_lossy().into_owned(),
        content,
        inspection,
    })
}

#[tauri::command]
pub fn inspect_backup(payload: String) -> Result<BackupInspection, String> {
    let (bundle, migrated) = parse_backup(&payload)?;
    Ok(inspect_bundle(&bundle, migrated))
}

#[tauri::command]
pub fn restore_backup(
    app: AppHandle,
    state: State<'_, StoreState>,
    payload: String,
) -> Result<BackupInspection, String> {
    let (bundle, migrated) = parse_backup(&payload)?;

    for kind in EXTENSION_KINDS {
        let items = bundle.extensions.get(kind).cloned().unwrap_or_default();
        extensions::replace_all(&app, kind, &items)?;
    }

    store::replace_all_sessions(&app, &bundle.sessions)?;
    let data = bundle.data.clone();
    with_store_write(state.inner(), &app, |stored| {
        *stored = data;
        Ok(())
    })?;

    Ok(inspect_bundle(&bundle, migrated))
}
