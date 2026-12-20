pub mod export;
pub use export::redact_sensitive;
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::PathBuf;
#[cfg(not(target_os = "windows"))]
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager};

struct LocalClock {
    year: i32,
    month: u8,
    day: u8,
    hour: u8,
    minute: u8,
    second: u8,
    millisecond: u16,
}

#[cfg(target_os = "windows")]
fn current_time() -> LocalClock {
    #[repr(C)]
    #[derive(Default)]
    struct SystemTimeRecord {
        year: u16,
        month: u16,
        day_of_week: u16,
        day: u16,
        hour: u16,
        minute: u16,
        second: u16,
        milliseconds: u16,
    }

    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn GetLocalTime(record: *mut SystemTimeRecord);
    }

    let mut record = SystemTimeRecord::default();
    unsafe {
        GetLocalTime(&mut record);
    }

    LocalClock {
        year: i32::from(record.year),
        month: record.month as u8,
        day: record.day as u8,
        hour: record.hour as u8,
        minute: record.minute as u8,
        second: record.second as u8,
        millisecond: record.milliseconds,
    }
}

#[cfg(not(target_os = "windows"))]
fn civil_from_days(days: i64) -> (i32, u8, u8) {
    let shifted = days + 719468;
    let era = if shifted >= 0 {
        shifted
    } else {
        shifted - 146096
    } / 146097;
    let day_of_era = (shifted - era * 146097) as u64;
    let year_of_era =
        (day_of_era - day_of_era / 1460 + day_of_era / 36524 - day_of_era / 146096) / 365;
    let year = year_of_era as i64 + era * 400;
    let day_of_year = day_of_era - (365 * year_of_era + year_of_era / 4 - year_of_era / 100);
    let month_index = (5 * day_of_year + 2) / 153;
    let day = (day_of_year - (153 * month_index + 2) / 5 + 1) as u8;
    let month = if month_index < 10 {
        month_index + 3
    } else {
        month_index - 9
    } as u8;
    let year = if month <= 2 { year + 1 } else { year } as i32;
    (year, month, day)
}

#[cfg(not(target_os = "windows"))]
fn current_time() -> LocalClock {
    let elapsed = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default();
    let seconds = elapsed.as_secs();
    let days = (seconds / 86_400) as i64;
    let seconds_of_day = seconds % 86_400;
    let (year, month, day) = civil_from_days(days);

    LocalClock {
        year,
        month,
        day,
        hour: (seconds_of_day / 3600) as u8,
        minute: ((seconds_of_day % 3600) / 60) as u8,
        second: (seconds_of_day % 60) as u8,
        millisecond: elapsed.subsec_millis() as u16,
    }
}

fn app_root(app: &AppHandle) -> PathBuf {
    if cfg!(debug_assertions) {
        if let Ok(cwd) = std::env::current_dir() {
            for ancestor in cwd.ancestors() {
                if ancestor.join("src-tauri").is_dir() && ancestor.join("package.json").is_file() {
                    return ancestor.to_path_buf();
                }
            }
        }
    }

    std::env::current_exe()
        .ok()
        .and_then(|path| path.parent().map(PathBuf::from))
        .or_else(|| app.path().app_data_dir().ok())
        .unwrap_or_else(|| PathBuf::from("."))
}

pub(super) fn logs_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let directory = app_root(app).join("logs");
    fs::create_dir_all(&directory).map_err(|error| format!("无法创建日志目录：{error}"))?;
    Ok(directory)
}

fn log_file(app: &AppHandle, clock: &LocalClock) -> Result<PathBuf, String> {
    let stamp = format!(
        "{:02}{:02}{:02}",
        clock.year.rem_euclid(100),
        clock.month,
        clock.day
    );
    Ok(logs_dir(app)?.join(format!("{stamp}.log")))
}

pub fn write_log(app: &AppHandle, level: &str, scope: &str, message: &str) -> Result<(), String> {
    let clock = current_time();
    let path = log_file(app, &clock)?;
    let normalized = message.replace(['\r', '\n'], " ");
    let redacted = redact_sensitive(&normalized, &[]);
    let line = format!(
        "{:04}-{:02}-{:02} {:02}:{:02}:{:02}.{:03} {:<5} [{}] {}\n",
        clock.year,
        clock.month,
        clock.day,
        clock.hour,
        clock.minute,
        clock.second,
        clock.millisecond,
        level.to_uppercase(),
        scope,
        redacted
    );
    let mut file = OpenOptions::new()
        .create(true)
        .append(true)
        .open(&path)
        .map_err(|error| format!("无法打开日志文件：{error}"))?;
    file.write_all(line.as_bytes())
        .map_err(|error| format!("写入日志失败：{error}"))
}
