mod analysis;
mod local;
mod public_http_api;
mod server_axum;
mod vello;

use axum::{Router, routing::post};
use orchestrator::coordinator::{CoordinatorFactory, limits};
use std::{io, sync::Arc};
use tower_http::{compression::CompressionLayer, services::ServeDir};

const PUBLIC: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../public");
const ADDRESS: &str = "127.0.0.1:5001";

#[tokio::main]
async fn main() -> io::Result<()> {
    let local_mode = std::env::args().nth(1).as_deref() == Some("--local");
    let app = if local_mode {
        eprintln!("Trusted local builds only. Rust source can read files accessible to this user.");
        Router::new().route("/compile", post(local::compile))
    } else {
        let workers = server_axum::WORKERS;
        let factory = CoordinatorFactory::new(Arc::new(limits::Global::new(workers, workers)));
        Router::new()
            .route("/compile", post(server_axum::compile))
            .with_state(Arc::new(factory))
    };
    let app = app
        .route("/analysis", post(analysis::query).with_state(local_mode))
        .fallback_service(ServeDir::new(PUBLIC))
        .layer(
            CompressionLayer::new()
                .gzip(true)
                .quality(tower_http::CompressionLevel::Fastest),
        );
    let listener = tokio::net::TcpListener::bind(ADDRESS).await?;
    println!("Vello GPU Playground at http://{ADDRESS}");
    axum::serve(listener, app).await
}
