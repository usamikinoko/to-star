use futures_util::future::{Either, select};
use std::pin::pin;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tokio::sync::watch;

pub const MAX_RETRIES: u32 = 5;
const BASE_DELAY_MS: u64 = 500;
const MAX_DELAY_MS: u64 = 8_000;
const MAX_RETRY_AFTER_MS: u64 = 30_000;

#[derive(Debug, Clone)]
pub struct RequestFailure {
    pub message: String,
    pub retryable: bool,
    pub retry_after: Option<Duration>,
}

impl RequestFailure {
    pub fn permanent(message: impl Into<String>) -> Self {
        Self {
            message: message.into(),
            retryable: false,
            retry_after: None,
        }
    }

    pub fn transient(message: impl Into<String>) -> Self {
        Self {
            message: message.into(),
            retryable: true,
            retry_after: None,
        }
    }
}

pub fn is_retryable_status(status: u16) -> bool {
    status == 408 || status == 425 || status == 429 || (500..=599).contains(&status)
}

pub fn is_retryable_message(message: &str) -> bool {
    let lower = message.to_lowercase();
    let permanent = [
        "invalid api key",
        "invalid_api_key",
        "incorrect api key",
        "unauthorized",
        "authentication",
        "permission denied",
        "invalid_request",
        "invalid request",
        "context length",
        "context_window",
        "maximum context",
        "request too large",
        "payload too large",
        "model not found",
        "model_not_found",
        "insufficient balance",
        "insufficient quota",
    ];

    if permanent.iter().any(|marker| lower.contains(marker)) {
        return false;
    }

    if lower.contains("error code: 5") || lower.contains("http 5") {
        return true;
    }

    let transient = [
        "502",
        "503",
        "504",
        "529",
        "429",
        "upstream",
        "bad gateway",
        "service unavailable",
        "gateway timeout",
        "internal server error",
        "server had an error",
        "overloaded",
        "overload",
        "rate limit",
        "too many requests",
        "timeout",
        "timed out",
        "temporarily",
        "try again",
        "connection reset",
        "connection refused",
        "connection closed",
        "broken pipe",
        "unexpected eof",
        "stream error",
        "network error",
        "error sending request",
        "error decoding response body",
        "empty response",
        "上游",
        "超时",
        "过载",
        "繁忙",
        "限流",
        "服务不可用",
    ];

    transient.iter().any(|marker| lower.contains(marker))
}

pub fn parse_retry_after(headers: &reqwest::header::HeaderMap) -> Option<Duration> {
    if let Some(ms) = headers
        .get("retry-after-ms")
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.trim().parse::<u64>().ok())
    {
        return Some(Duration::from_millis(ms.min(MAX_RETRY_AFTER_MS)));
    }

    let seconds = headers
        .get(reqwest::header::RETRY_AFTER)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.trim().parse::<f64>().ok())
        .filter(|value| value.is_finite() && *value >= 0.0)?;
    Some(Duration::from_millis(
        ((seconds * 1000.0) as u64).min(MAX_RETRY_AFTER_MS),
    ))
}

fn jitter_ms() -> u64 {
    let millis = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| u64::from(duration.subsec_nanos() / 1_000_000))
        .unwrap_or(0);
    millis % 251
}

pub fn backoff_delay(retry_index: u32, retry_after: Option<Duration>) -> Duration {
    if let Some(server_delay) = retry_after {
        return server_delay.clamp(
            Duration::from_millis(200),
            Duration::from_millis(MAX_RETRY_AFTER_MS),
        );
    }

    let base = (BASE_DELAY_MS << retry_index.min(4)).min(MAX_DELAY_MS);
    Duration::from_millis(base + jitter_ms())
}

pub fn short_error(message: &str, limit: usize) -> String {
    let compact = message.split_whitespace().collect::<Vec<_>>().join(" ");

    if compact.chars().count() <= limit {
        return compact;
    }

    let mut clipped: String = compact.chars().take(limit).collect();
    clipped.push('…');
    clipped
}

pub async fn wait_or_stop(stop: &mut watch::Receiver<bool>, delay: Duration) -> bool {
    if *stop.borrow() {
        return true;
    }

    let stopped = {
        let sleep = pin!(tokio::time::sleep(delay));
        let changed = pin!(stop.changed());

        matches!(select(sleep, changed).await, Either::Right(_))
    };

    stopped || *stop.borrow()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn retries_transient_statuses_only() {
        assert!(is_retryable_status(502));
        assert!(is_retryable_status(429));
        assert!(is_retryable_status(503));
        assert!(!is_retryable_status(400));
        assert!(!is_retryable_status(401));
        assert!(!is_retryable_status(404));
    }

    #[test]
    fn classifies_error_messages() {
        assert!(is_retryable_message("请求失败（502）：error code: 502"));
        assert!(is_retryable_message("Upstream request failed"));
        assert!(is_retryable_message("stream error: connection reset"));
        assert!(!is_retryable_message("invalid api key"));
        assert!(!is_retryable_message("maximum context length exceeded"));
    }

    #[test]
    fn backoff_respects_bounds_and_server_delay() {
        assert_eq!(
            backoff_delay(0, Some(Duration::from_secs(2))),
            Duration::from_secs(2)
        );
        assert_eq!(
            backoff_delay(0, Some(Duration::from_secs(60))),
            Duration::from_millis(MAX_RETRY_AFTER_MS)
        );
        let delay = backoff_delay(4, None);
        assert!(delay >= Duration::from_millis(MAX_DELAY_MS));
        assert!(delay <= Duration::from_millis(MAX_DELAY_MS + 250));
    }
}
