use std::{collections::HashMap, sync::Arc};

use tokio::sync::{broadcast, Mutex};

pub async fn get_or_create_channel(
    hub: Arc<Mutex<HashMap<String, broadcast::Sender<String>>>>,
    diagram_id: &str,
) -> broadcast::Sender<String> {
    let mut guard = hub.lock().await;
    guard
        .entry(diagram_id.to_string())
        .or_insert_with(|| {
            let (sender, _) = broadcast::channel(128);
            sender
        })
        .clone()
}
