use axum::{
    extract::{
        ws::{Message, WebSocket},
        Path, State, WebSocketUpgrade,
    },
    http::{header, HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    Json,
};
use futures::{SinkExt, StreamExt};
use serde_json::json;

use crate::{
    app::state::AppState,
    domain::model::{
        DiagramDocument, DiagramGraphPayload, GenerateResponse, ImportRequest, ImportResponse,
        RenderRequest, SavedDiagramSummary,
    },
    services::{
        collaboration::get_or_create_channel, parser::parse_plantuml,
        plantuml_renderer::render_bytes, plantuml_service::generate_plantuml as build_plantuml,
    },
};

pub async fn healthcheck() -> impl IntoResponse {
    Json(json!({ "status": "ok" }))
}

pub async fn generate_plantuml(
    Json(payload): Json<DiagramGraphPayload>,
) -> Result<Json<GenerateResponse>, (StatusCode, String)> {
    Ok(Json(GenerateResponse {
        plantuml: build_plantuml(&payload),
    }))
}

pub async fn import_plantuml(
    Json(payload): Json<ImportRequest>,
) -> Result<Json<ImportResponse>, (StatusCode, String)> {
    Ok(Json(parse_plantuml(&payload.plantuml)))
}

pub async fn save_diagram(
    State(state): State<AppState>,
    Json(payload): Json<DiagramDocument>,
) -> Result<Json<serde_json::Value>, (StatusCode, String)> {
    let id = state
        .repository
        .save(payload)
        .await
        .map_err(internal_error)?;
    Ok(Json(json!({ "id": id })))
}

pub async fn list_diagrams(
    State(state): State<AppState>,
) -> Result<Json<Vec<SavedDiagramSummary>>, (StatusCode, String)> {
    Ok(Json(state.repository.list().await.map_err(internal_error)?))
}

pub async fn get_diagram(
    Path(id): Path<String>,
    State(state): State<AppState>,
) -> Result<Json<DiagramDocument>, (StatusCode, String)> {
    Ok(Json(
        state.repository.load(&id).await.map_err(not_found_error)?,
    ))
}

pub async fn render_svg(
    State(state): State<AppState>,
    Json(payload): Json<RenderRequest>,
) -> Result<Response, (StatusCode, String)> {
    let body = render_bytes(&state.plantuml_server_url, "svg", payload.plantuml)
        .await
        .map_err(internal_error)?;
    Ok(([(header::CONTENT_TYPE, "image/svg+xml")], body).into_response())
}

pub async fn render_png(
    State(state): State<AppState>,
    Json(payload): Json<RenderRequest>,
) -> Result<Response, (StatusCode, String)> {
    let body = render_bytes(&state.plantuml_server_url, "png", payload.plantuml)
        .await
        .map_err(internal_error)?;
    let mut headers = HeaderMap::new();
    headers.insert(header::CONTENT_TYPE, "image/png".parse().unwrap());
    Ok((headers, body).into_response())
}

pub async fn ws_sync(
    ws: WebSocketUpgrade,
    Path(diagram_id): Path<String>,
    State(state): State<AppState>,
) -> impl IntoResponse {
    ws.on_upgrade(move |socket| handle_socket(socket, state, diagram_id))
}

async fn handle_socket(socket: WebSocket, state: AppState, diagram_id: String) {
    let channel = get_or_create_channel(state.collaboration_hub.clone(), &diagram_id).await;
    let mut rx = channel.subscribe();
    let (mut sender, mut receiver) = socket.split();

    let send_task = tokio::spawn(async move {
        while let Ok(message) = rx.recv().await {
            if sender.send(Message::Text(message.into())).await.is_err() {
                break;
            }
        }
    });

    while let Some(Ok(message)) = receiver.next().await {
        if let Message::Text(text) = message {
            let _ = channel.send(text.to_string());
        }
    }

    send_task.abort();
}

fn internal_error(error: impl std::fmt::Display) -> (StatusCode, String) {
    (StatusCode::INTERNAL_SERVER_ERROR, error.to_string())
}

fn not_found_error(error: impl std::fmt::Display) -> (StatusCode, String) {
    (StatusCode::NOT_FOUND, error.to_string())
}
