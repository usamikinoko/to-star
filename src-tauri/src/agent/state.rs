use std::collections::HashMap;
use std::sync::Mutex;
use tokio::sync::watch;

#[derive(Default)]
pub struct GenerationState {
    running: Mutex<HashMap<String, watch::Sender<bool>>>,
}

impl GenerationState {
    pub fn start(&self, session_id: &str) -> Result<watch::Receiver<bool>, String> {
        let mut running = self
            .running
            .lock()
            .map_err(|_| "生成状态锁异常".to_string())?;

        if running.contains_key(session_id) {
            return Err("上一条回复还在生成".to_string());
        }

        let (sender, receiver) = watch::channel(false);
        running.insert(session_id.to_string(), sender);
        Ok(receiver)
    }

    pub fn stop(&self, session_id: &str) {
        if let Ok(running) = self.running.lock() {
            if let Some(sender) = running.get(session_id) {
                let _ = sender.send(true);
            }
        }
    }

    pub fn finish(&self, session_id: &str) {
        if let Ok(mut running) = self.running.lock() {
            running.remove(session_id);
        }
    }
}
