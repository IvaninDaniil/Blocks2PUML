use std::{collections::HashMap, sync::Arc};

use tokio::sync::{broadcast, Mutex};

use crate::storage::repository::DiagramRepository;

#[derive(Clone)]
pub struct AppState {
    pub repository: DiagramRepository,
    pub collaboration_hub: Arc<Mutex<HashMap<String, broadcast::Sender<String>>>>,
    pub plantuml_server_url: String,
}

impl AppState {
    pub fn new(repository: DiagramRepository) -> Self {
        Self {
            repository,
            collaboration_hub: Arc::new(Mutex::new(HashMap::new())),
            plantuml_server_url: std::env::var("PLANTUML_SERVER_URL")
                .unwrap_or_else(|_| "http://plantuml-server:8080".to_string()),
        }
    }
}
