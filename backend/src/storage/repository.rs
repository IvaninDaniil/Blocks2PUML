use std::{
    path::{Path, PathBuf},
    sync::Arc,
};

use chrono::Utc;
use tokio::{fs, sync::Mutex};
use uuid::Uuid;

use crate::domain::model::{DiagramDocument, SavedDiagramSummary};

#[derive(Clone)]
pub struct DiagramRepository {
    root: Arc<PathBuf>,
    lock: Arc<Mutex<()>>,
}

impl DiagramRepository {
    pub async fn new(path: impl AsRef<Path>) -> Result<Self, std::io::Error> {
        fs::create_dir_all(path.as_ref()).await?;
        Ok(Self {
            root: Arc::new(path.as_ref().to_path_buf()),
            lock: Arc::new(Mutex::new(())),
        })
    }

    pub async fn save(&self, mut diagram: DiagramDocument) -> Result<String, String> {
        let _guard = self.lock.lock().await;
        let id = diagram
            .id
            .clone()
            .unwrap_or_else(|| Uuid::new_v4().to_string());
        diagram.id = Some(id.clone());
        let body = serde_json::to_vec_pretty(&diagram).map_err(|error| error.to_string())?;
        fs::write(self.root.join(format!("{id}.json")), body)
            .await
            .map_err(|error| error.to_string())?;
        Ok(id)
    }

    pub async fn list(&self) -> Result<Vec<SavedDiagramSummary>, String> {
        let _guard = self.lock.lock().await;
        let mut entries = fs::read_dir(self.root.as_ref())
            .await
            .map_err(|error| error.to_string())?;
        let mut diagrams = Vec::new();

        while let Some(entry) = entries
            .next_entry()
            .await
            .map_err(|error| error.to_string())?
        {
            let metadata = entry.metadata().await.map_err(|error| error.to_string())?;
            let raw = fs::read(entry.path())
                .await
                .map_err(|error| error.to_string())?;
            let diagram: DiagramDocument =
                serde_json::from_slice(&raw).map_err(|error| error.to_string())?;
            diagrams.push(SavedDiagramSummary {
                id: diagram.id.unwrap_or_default(),
                name: diagram.name,
                updated_at: metadata
                    .modified()
                    .map(chrono::DateTime::<Utc>::from)
                    .unwrap_or_else(|_| Utc::now()),
            });
        }

        diagrams.sort_by(|left, right| right.updated_at.cmp(&left.updated_at));
        Ok(diagrams)
    }

    pub async fn load(&self, id: &str) -> Result<DiagramDocument, String> {
        let _guard = self.lock.lock().await;
        let raw = fs::read(self.root.join(format!("{id}.json")))
            .await
            .map_err(|error| error.to_string())?;
        serde_json::from_slice(&raw).map_err(|error| error.to_string())
    }
}
