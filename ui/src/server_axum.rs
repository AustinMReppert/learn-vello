use crate::{
    public_http_api as api,
    vello::{TEMPLATE, resolve_main},
};
use axum::{
    Json,
    extract::State,
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
};
use orchestrator::coordinator::{
    Channel, CodeFile, CompileRequest, CompileTarget, CoordinatorFactory, CrateType, DockerBackend,
    Edition, Mode,
};
use std::{io, sync::Arc, time::Duration};
use tokio::{
    process::Command,
    sync::{Mutex, RwLock, RwLockReadGuard, Semaphore, oneshot},
    time::timeout,
};

const MAIN: &str = include_str!("../../compiler/base/src/main.rs");
const EXAMPLES: &[&str] = &[
    include_str!("../../public/examples/orbit.rs"),
    include_str!("../../public/examples/circle.rs"),
    include_str!("../../public/examples/sunset.rs"),
    include_str!("../../public/examples/text.rs"),
    include_str!("../../public/examples/scene.rs"),
    include_str!("../../public/examples/scene/rect.rs"),
    include_str!("../../public/examples/fill.rs"),
    include_str!("../../public/examples/stroke.rs"),
    include_str!("../../public/examples/fill_blurred_rounded_rect.rs"),
    include_str!("../../public/examples/glyph_run.rs"),
    include_str!("../../public/examples/push_clip.rs"),
    include_str!("../../public/examples/pop_clip.rs"),
    include_str!("../../public/examples/push_layer.rs"),
    include_str!("../../public/examples/pop_layer.rs"),
    include_str!("../../public/examples/transforms/rotation.rs"),
    include_str!("../../public/examples/paint/basic.rs"),
    include_str!("../../public/examples/paint/colors.rs"),
    include_str!("../../public/examples/scene/gradient.rs"),
    include_str!("../../public/examples/paint/radial.rs"),
    include_str!("../../public/examples/paint/sweep.rs"),
    include_str!("../../public/examples/paint/stops.rs"),
    include_str!("../../public/examples/paint/extend.rs"),
    include_str!("../../public/examples/paint/transform.rs"),
    include_str!("../../public/examples/strokes/width.rs"),
    include_str!("../../public/examples/images/pixmap.rs"),
    include_str!("../../public/examples/compositing/opacity.rs"),
    include_str!("../../public/examples/filters/blur.rs"),
    include_str!("../../public/examples/performance/rectangles.rs"),
];

// Only the published examples can occupy a slot. Never store a visitor's edits.
struct Image {
    revision: String,
    examples: [Mutex<Option<api::CompileResponse>>; EXAMPLES.len()],
}

impl Image {
    const fn new(revision: String) -> Self {
        Self {
            revision,
            examples: [const { Mutex::const_new(None) }; EXAMPLES.len()],
        }
    }
}

pub const WORKERS: usize = 2;
const QUEUE: usize = 4;
const BUSY: (StatusCode, &str) = (
    StatusCode::SERVICE_UNAVAILABLE,
    "Compiler busy. Try again shortly.",
);

static IMAGE: RwLock<Image> = RwLock::const_new(Image::new(String::new()));

pub async fn active_revision() -> String {
    IMAGE.read().await.revision.clone()
}

// Keep the tag on the resolved revision while workers are using it.
async fn prepare_image() -> io::Result<RwLockReadGuard<'static, Image>> {
    let current = IMAGE.read().await;
    if current.revision == resolve_main().await? {
        return Ok(current);
    }
    drop(current);
    let mut active = IMAGE.write().await;
    // Another worker may have refreshed the image while we were waiting.
    let revision = resolve_main().await?;
    if active.revision != revision {
        let mut build = Command::new("docker");
        build.kill_on_drop(true).args([
            "build",
            "--build-arg",
            &format!("VELLO_MAIN={revision}"),
            "-t",
            "vello-gpu-playground",
            TEMPLATE,
        ]);
        // A cold dependency build is host setup, separate from the user compile.
        let status = timeout(Duration::from_secs(1800), build.status()).await??;
        if !status.success() {
            return Err(io::Error::other(
                "Cannot build the Vello GPU compiler image.",
            ));
        }
        eprintln!("Using Vello main at {revision}");
        *active = Image::new(revision);
        crate::analysis::warm();
    }
    Ok(active.downgrade())
}

fn scene_request(code: String) -> CompileRequest {
    CompileRequest {
        target: CompileTarget::Wasm,
        channel: Channel::Stable,
        crate_type: CrateType::Binary,
        mode: Mode::Debug,
        edition: Edition::Rust2024,
        tests: false,
        backtrace: false,
        code: orchestrator::coordinator::Code::Multiple(vec![
            CodeFile {
                name: "src/main.rs".into(),
                content: MAIN.into(),
            },
            CodeFile {
                name: "src/scene.rs".into(),
                content: code,
            },
        ]),
    }
}

pub async fn compile(
    State(factory): State<Arc<CoordinatorFactory>>,
    headers: HeaderMap,
    Json(req): Json<api::CompileRequest>,
) -> Result<Response, (StatusCode, &'static str)> {
    // Bound work before starting Git or Docker, including requests waiting for a worker.
    static CAPACITY: Semaphore = Semaphore::const_new(WORKERS + QUEUE);
    static RUNNING: Semaphore = Semaphore::const_new(WORKERS);
    let admitted = CAPACITY.try_acquire().map_err(|_| BUSY)?;

    // Disconnects cancel compilation, but must not cancel Docker cleanup or free a slot early.
    let (mut reply, response) = oneshot::channel();
    tokio::spawn(async move {
        let _admitted = admitted;
        let image = match prepare_image().await {
            Ok(image) => image,
            Err(err) => {
                eprintln!("Compiler update failed: {err}");
                let _ = reply.send(Err((
                    StatusCode::SERVICE_UNAVAILABLE,
                    "Cannot prepare Vello main. Check Git, Docker and the server log.",
                )));
                return;
            }
        };
        // A tab can revalidate its last successful module without transferring it again.
        if headers
            .get("x-vello-revision")
            .is_some_and(|value| value == image.revision.as_str())
        {
            let _ = reply.send(Ok(StatusCode::NO_CONTENT.into_response()));
            return;
        }
        let mut slot = None;
        if let Some(index) = EXAMPLES
            .iter()
            .position(|code| code.replace("\r\n", "\n") == req.code)
        {
            let cached = image.examples[index].lock().await;
            if let Some(example) = cached.as_ref() {
                let _ = reply.send(Ok(Json(example).into_response()));
                return;
            }
            slot = Some(cached);
        }
        let Ok(Ok(_running)) = timeout(Duration::from_secs(15), RUNNING.acquire()).await else {
            let _ = reply.send(Err(BUSY));
            return;
        };
        let coordinator = factory.build::<DockerBackend>();
        tokio::select! {
            biased;
            _ = reply.closed() => {},
            output = timeout(Duration::from_secs(30), coordinator.compile(scene_request(req.code))) => {
                let result = match output {
                    Ok(Ok(output)) => {
                        let result = api::CompileResponse::from_worker(output, image.revision.clone());
                        if result.success && let Some(mut cached) = slot {
                            *cached = Some(result.clone());
                        }
                        Ok(Json(result).into_response())
                    }
                    Ok(Err(err)) => {
                        eprintln!("Compiler unavailable: {err:?}");
                        Err((StatusCode::SERVICE_UNAVAILABLE, "Cannot start the Vello GPU compiler. Check Docker and the vello-gpu-playground image."))
                    }
                    Err(_) => Err((StatusCode::GATEWAY_TIMEOUT, "Compilation timed out after 30 seconds.")),
                };
                let _ = reply.send(result);
            }
        }
        match timeout(Duration::from_secs(10), coordinator.shutdown()).await {
            Ok(Ok(_)) => {}
            Ok(Err(err)) => eprintln!("Worker shutdown: {err:?}"),
            Err(_) => eprintln!("Docker worker shutdown timed out"),
        }
    });
    response.await.map_err(|_| BUSY)?
}
