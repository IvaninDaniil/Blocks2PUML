pub mod state;

use axum::{
    routing::{get, post},
    Router,
};
use tower_http::{cors::CorsLayer, trace::TraceLayer};

use crate::{
    api::handlers::{
        generate_plantuml, get_diagram, healthcheck, import_plantuml, list_diagrams, render_png,
        render_svg, save_diagram, ws_sync,
    },
    storage::repository::DiagramRepository,
};

use self::state::AppState;

pub fn build_app(repository: DiagramRepository) -> Router {
    Router::new()
        .route("/health", get(healthcheck))
        .route("/generate", post(generate_plantuml))
        .route("/import", post(import_plantuml))
        .route("/save", post(save_diagram))
        .route("/diagrams", get(list_diagrams))
        .route("/diagram/:id", get(get_diagram))
        .route("/render/svg", post(render_svg))
        .route("/render/png", post(render_png))
        .route("/ws/:diagram_id", get(ws_sync))
        .layer(CorsLayer::permissive())
        .layer(TraceLayer::new_for_http())
        .with_state(AppState::new(repository))
}
