mod api;
mod app;
mod domain;
mod services;
mod storage;

use std::net::SocketAddr;

use app::build_app;
use storage::repository::DiagramRepository;

#[tokio::main]
async fn main() {
    let repository = DiagramRepository::new("data/diagrams")
        .await
        .expect("repository initialization failed");
    let app = build_app(repository);
    let address = SocketAddr::from(([0, 0, 0, 0], 8080));

    let listener = tokio::net::TcpListener::bind(address)
        .await
        .expect("failed to bind server");

    axum::serve(listener, app).await.expect("server failed");
}
