use axum::{
    Router,
    extract::Request,
    http::{HeaderValue, StatusCode, header},
    middleware::{self, Next},
    response::Response,
};
use std::io;
use tower_http::{compression::CompressionLayer, services::ServeDir};

const PUBLIC: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../public");
const ADDRESS: &str = "127.0.0.1:5001";

// Browser rustc uses shared WebAssembly memory across workers. Both the page
// and its workers must opt in to cross-origin isolation.
async fn browser_headers(request: Request, next: Next) -> Response {
    let cache = request
        .uri()
        .path()
        .strip_prefix("/vendor/rust/")
        .map(|asset| {
            if asset
                .split(|c: char| !c.is_ascii_hexdigit())
                .any(|part| part.len() >= 8)
            {
                "public, max-age=31536000, immutable"
            } else {
                "no-cache"
            }
        });
    let mut response = next.run(request).await;
    let status = response.status();
    let headers = response.headers_mut();
    headers.insert(
        "cross-origin-opener-policy",
        HeaderValue::from_static("same-origin"),
    );
    headers.insert(
        "cross-origin-embedder-policy",
        HeaderValue::from_static("require-corp"),
    );
    if let Some(cache) = cache
        && (status.is_success() || status == StatusCode::NOT_MODIFIED)
    {
        headers.insert(header::CACHE_CONTROL, HeaderValue::from_static(cache));
    }
    response
}

fn app() -> Router {
    Router::new()
        .fallback_service(ServeDir::new(PUBLIC).precompressed_br())
        .layer(
            CompressionLayer::new()
                .gzip(true)
                .quality(tower_http::CompressionLevel::Fastest),
        )
        .layer(middleware::from_fn(browser_headers))
}

#[tokio::main]
async fn main() -> io::Result<()> {
    let listener = tokio::net::TcpListener::bind(ADDRESS).await?;
    println!("Vello GPU Playground at http://{ADDRESS}");
    axum::serve(listener, app()).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::body::Body;
    use tower::ServiceExt;

    #[tokio::test]
    async fn browser_pages_and_scripts_are_isolated() {
        let app = app();
        for path in ["/", "/docs/scene/fill.html", "/preview.html", "/app.js"] {
            let req = Request::get(path).body(Body::empty()).unwrap();
            let res = app.clone().oneshot(req).await.unwrap();
            assert_eq!(res.status(), StatusCode::OK);
            assert_eq!(res.headers()["cross-origin-opener-policy"], "same-origin");
            assert_eq!(
                res.headers()["cross-origin-embedder-policy"],
                "require-corp"
            );
        }
    }

    #[tokio::test]
    async fn server_rejects_compilation_and_analysis() {
        let app = app();
        for path in ["/compile", "/analysis"] {
            let req = Request::post(path).body(Body::empty()).unwrap();
            let res = app.clone().oneshot(req).await.unwrap();
            assert_eq!(res.status(), StatusCode::METHOD_NOT_ALLOWED);
        }
    }

    #[tokio::test]
    async fn only_versioned_compiler_assets_are_immutable() {
        // The compiler bundle is generated separately from the server.
        let app = Router::new()
            .fallback(|| async { StatusCode::OK })
            .layer(middleware::from_fn(browser_headers));
        for (file, cache) in [
            ("manifest.json", "no-cache"),
            ("Cargo.lock", "no-cache"),
            (
                "rustc-718dc0a61e41.wasm",
                "public, max-age=31536000, immutable",
            ),
        ] {
            let req = Request::get(format!("/vendor/rust/{file}"))
                .body(Body::empty())
                .unwrap();
            let res = app.clone().oneshot(req).await.unwrap();
            assert_eq!(res.headers()[header::CACHE_CONTROL], cache);
        }
    }
}
