use std::time::{SystemTime, UNIX_EPOCH};

const DETAIL_LIMIT: usize = 4_000;

pub fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_millis() as u64)
        .unwrap_or_default()
}

pub fn clip_detail(text: &str) -> String {
    if text.chars().count() <= DETAIL_LIMIT {
        return text.to_string();
    }

    let mut clipped: String = text.chars().take(DETAIL_LIMIT).collect();
    clipped.push_str("\n…（已截断）");
    clipped
}
