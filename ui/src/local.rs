// Explicit development mode for machines without Docker. No user code runs natively.
use crate::{
    ADDRESS,
    public_http_api::{CompileRequest, CompileResponse},
    vello::{TEMPLATE, main_revision},
};
use axum::{
    Json,
    http::{HeaderMap, StatusCode, header},
};
use base64::{Engine, engine::general_purpose::STANDARD};
use std::{fs, io, path::Path, process::Command, sync::Mutex};

pub const PROJECT: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/target/local");
static PROJECT_LOCK: Mutex<Option<String>> = Mutex::new(None);

pub async fn compile(
    headers: HeaderMap,
    Json(req): Json<CompileRequest>,
) -> Result<Json<CompileResponse>, (StatusCode, String)> {
    if headers.get(header::HOST).is_none_or(|h| h != ADDRESS)
        || headers
            .get(header::ORIGIN)
            .is_some_and(|h| h != format!("http://{ADDRESS}").as_str())
    {
        return Err((
            StatusCode::FORBIDDEN,
            "Open the local playground on 127.0.0.1.".into(),
        ));
    }
    tokio::task::spawn_blocking(move || build(req.code))
        .await
        .map_err(io::Error::other)
        .and_then(|r| r)
        .map(Json)
        .map_err(|e| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                format!("Local compiler: {e}"),
            )
        })
}

fn build(source: String) -> io::Result<CompileResponse> {
    // Share Cargo's dependency cache, and keep edits out of the checked-in template.
    let mut active = PROJECT_LOCK.lock().unwrap();
    let revision = main_revision()?;
    let project = Path::new(PROJECT);
    fs::create_dir_all(project.join("src"))?;
    for path in ["Cargo.toml", "src/main.rs", "src/Roboto-Regular.ttf"] {
        fs::copy(Path::new(TEMPLATE).join(path), project.join(path))?;
    }
    fs::write(project.join("src/scene.rs"), source)?;

    if active.as_ref() != Some(&revision) {
        fs::copy(
            Path::new(TEMPLATE).join("Cargo.lock"),
            project.join("Cargo.lock"),
        )?;
        let result = Command::new("cargo")
            .current_dir(project)
            .args(["update", "-p", "vello_gpu", "--precise", &revision])
            .output()?;
        if !result.status.success() {
            return Err(io::Error::other(
                String::from_utf8_lossy(&result.stderr).into_owned(),
            ));
        }
        eprintln!("Using Vello main at {revision}");
        *active = Some(revision.clone());
    }

    let mut output = Command::new("cargo")
        .current_dir(project)
        .env_remove("CARGO_TARGET_DIR")
        .args([
            "build",
            "--locked",
            "--target",
            "wasm32-unknown-unknown",
            "--bin",
            "playground",
        ])
        .output()?;
    let mut code = String::new();
    if output.status.success() {
        let bindings = Command::new("wasm-bindgen")
            .current_dir(project)
            .args([
                "target/wasm32-unknown-unknown/debug/playground.wasm",
                "--target",
                "web",
                "--remove-name-section",
                "--no-typescript",
                "--out-name",
                "app",
                "--out-dir",
                "target/pkg",
            ])
            .output()?;
        if bindings.status.success() {
            code = fs::read_to_string(project.join("target/pkg/app.js"))?;
            code.push_str("\nconst wasmBase64 = '");
            STANDARD.encode_string(fs::read(project.join("target/pkg/app_bg.wasm"))?, &mut code);
            code.push_str("';\nexport { wasmBase64 as wasm };\n");
        } else {
            output = bindings;
        }
    }
    Ok(CompileResponse {
        revision,
        success: output.status.success(),
        exit_detail: output.status.to_string(),
        code,
        stdout: String::from_utf8_lossy(&output.stdout).into(),
        stderr: String::from_utf8_lossy(&output.stderr).into(),
    })
}
