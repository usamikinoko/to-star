use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

pub fn data_file(app: &AppHandle) -> Result<PathBuf, String> {
    let directory = app
        .path()
        .app_data_dir()
        .map_err(|error| format!("无法获取数据目录：{error}"))?;

    fs::create_dir_all(&directory).map_err(|error| format!("无法创建数据目录：{error}"))?;

    Ok(directory.join("data.json"))
}
