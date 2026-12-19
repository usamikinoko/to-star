use super::models::AppData;
use super::paths::data_file;
use std::fs;
use std::sync::Mutex;
use tauri::AppHandle;

#[derive(Default)]
pub struct StoreState {
    lock: Mutex<()>,
}

pub fn read_data(app: &AppHandle) -> Result<AppData, String> {
    let path = data_file(app)?;

    if !path.exists() {
        return Ok(AppData::default());
    }

    let content =
        fs::read_to_string(&path).map_err(|error| format!("读取本地数据失败：{error}"))?;

    if content.trim().is_empty() {
        return Ok(AppData::default());
    }

    serde_json::from_str(&content).map_err(|error| format!("解析本地数据失败：{error}"))
}

pub fn write_data(app: &AppHandle, data: &AppData) -> Result<(), String> {
    let path = data_file(app)?;
    let content = serde_json::to_string_pretty(data)
        .map_err(|error| format!("序列化本地数据失败：{error}"))?;

    fs::write(&path, content).map_err(|error| format!("写入本地数据失败：{error}"))
}

pub fn with_store_read<T>(
    state: &StoreState,
    app: &AppHandle,
    action: impl FnOnce(&AppData) -> Result<T, String>,
) -> Result<T, String> {
    let _guard = state
        .lock
        .lock()
        .map_err(|_| "本地数据存储锁异常".to_string())?;
    let data = read_data(app)?;
    action(&data)
}

pub fn with_store_write<T>(
    state: &StoreState,
    app: &AppHandle,
    action: impl FnOnce(&mut AppData) -> Result<T, String>,
) -> Result<T, String> {
    let _guard = state
        .lock
        .lock()
        .map_err(|_| "本地数据存储锁异常".to_string())?;
    let mut data = read_data(app)?;
    let result = action(&mut data)?;
    write_data(app, &data)?;
    Ok(result)
}
