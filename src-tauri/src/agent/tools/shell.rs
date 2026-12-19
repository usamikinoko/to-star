use serde_json::Value;
use std::io::Read;
use std::path::Path;
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};
use tokio::sync::watch;

const OUTPUT_LIMIT: usize = 12_000;

fn clip(text: &str) -> String {
    if text.chars().count() <= OUTPUT_LIMIT {
        return text.to_string();
    }

    let mut value: String = text.chars().take(OUTPUT_LIMIT).collect();
    value.push_str("\n…（输出过长，已截断）");
    value
}

fn shell_program() -> String {
    if cfg!(target_os = "windows") {
        let modern = r"C:\Program Files\PowerShell\7\pwsh.exe";

        if Path::new(modern).is_file() {
            return modern.to_string();
        }

        let legacy = r"C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe";

        if Path::new(legacy).is_file() {
            return legacy.to_string();
        }
    }

    "pwsh".to_string()
}

fn spawn_reader<R: Read + Send + 'static>(mut reader: R) -> std::thread::JoinHandle<String> {
    std::thread::spawn(move || {
        let mut bytes = Vec::new();
        let _ = reader.read_to_end(&mut bytes);
        String::from_utf8_lossy(&bytes).into_owned()
    })
}

pub fn run_pwsh_with_stop(
    root: &Path,
    args: &Value,
    stop: &watch::Receiver<bool>,
) -> Result<(bool, String), String> {
    run_pwsh_cancellable(root, args, Some(stop))
}

fn run_pwsh_cancellable(
    root: &Path,
    args: &Value,
    stop: Option<&watch::Receiver<bool>>,
) -> Result<(bool, String), String> {
    let command = args
        .get("command")
        .and_then(Value::as_str)
        .filter(|value| !value.trim().is_empty())
        .ok_or_else(|| "缺少参数：command".to_string())?;
    let timeout_ms = args
        .get("timeout_ms")
        .and_then(Value::as_u64)
        .unwrap_or(60_000)
        .clamp(1_000, 300_000);
    let prelude =
        "[Console]::OutputEncoding=[Text.Encoding]::UTF8; $OutputEncoding=[Text.Encoding]::UTF8; ";
    let program = shell_program();
    let mut process = Command::new(&program);
    process
        .current_dir(root)
        .arg("-NoLogo")
        .arg("-NoProfile")
        .arg("-NonInteractive")
        .arg("-Command")
        .arg(format!("{prelude}{command}"))
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    let mut child = process
        .spawn()
        .map_err(|error| format!("启动 PowerShell 失败：{error}"))?;
    let stdout_reader = child.stdout.take().map(spawn_reader);
    let stderr_reader = child.stderr.take().map(spawn_reader);
    let started = Instant::now();
    let mut exit_code: Option<i32> = None;
    let mut timed_out = false;
    let mut cancelled = false;

    loop {
        match child.try_wait() {
            Ok(Some(status)) => {
                exit_code = Some(status.code().unwrap_or(-1));
                break;
            }
            Ok(None) => {}
            Err(error) => {
                let _ = child.kill();
                return Err(format!("等待命令失败：{error}"));
            }
        }

        if stop.map(|signal| *signal.borrow()).unwrap_or(false) {
            cancelled = true;
            let _ = child.kill();
            break;
        }

        if started.elapsed() >= Duration::from_millis(timeout_ms) {
            timed_out = true;
            let _ = child.kill();
            break;
        }

        std::thread::sleep(Duration::from_millis(25));
    }

    if timed_out || cancelled {
        let _ = child.wait();
    }

    let stdout = stdout_reader
        .and_then(|handle| handle.join().ok())
        .unwrap_or_default();
    let stderr = stderr_reader
        .and_then(|handle| handle.join().ok())
        .unwrap_or_default();

    if timed_out {
        return Ok((false, format!("命令超时（{}ms）已终止", timeout_ms)));
    }

    if cancelled {
        return Ok((false, "命令已停止".to_string()));
    }

    let code = exit_code.unwrap_or(-1);
    let mut parts = Vec::new();

    if !stdout.trim().is_empty() {
        parts.push(stdout.trim_end().to_string());
    }

    if !stderr.trim().is_empty() {
        parts.push(format!("[stderr]\n{}", stderr.trim_end()));
    }

    if parts.is_empty() {
        parts.push(format!("（无输出，退出码 {code}）"));
    } else if code != 0 {
        parts.insert(0, format!("退出码 {code}"));
    }

    Ok((code == 0, clip(&parts.join("\n"))))
}
