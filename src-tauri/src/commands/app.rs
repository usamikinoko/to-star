use std::process::Command;
use tauri::WebviewWindow;

const REPOSITORY_URL: &str = "https://github.com/usamikinoko/to-star";

#[tauri::command]
pub fn open_repository() -> Result<(), String> {
    #[cfg(target_os = "windows")]
    let mut command = {
        let mut command = Command::new("cmd");
        command.args(["/C", "start", "", REPOSITORY_URL]);
        command
    };

    #[cfg(target_os = "macos")]
    let mut command = {
        let mut command = Command::new("open");
        command.arg(REPOSITORY_URL);
        command
    };

    #[cfg(all(unix, not(target_os = "macos")))]
    let mut command = {
        let mut command = Command::new("xdg-open");
        command.arg(REPOSITORY_URL);
        command
    };

    command
        .spawn()
        .map(|_| ())
        .map_err(|error| format!("打开源码仓库失败：{error}"))
}

#[tauri::command]
pub fn open_devtools(window: WebviewWindow) {
    window.open_devtools();
}
