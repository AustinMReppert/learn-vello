use crate::{local, server_axum, vello::TEMPLATE};
use percent_encoding::{CONTROLS, utf8_percent_encode};
use std::{io, path::Path, process::Stdio, time::Duration};
use tokio::{fs, process::Command, time::timeout};

#[derive(PartialEq)]
pub enum Workspace {
    Local(Vec<u8>),
    Docker(String),
}

impl Workspace {
    pub async fn current(local_mode: bool) -> io::Result<Self> {
        if local_mode {
            Ok(Self::Local(
                fs::read(Path::new(local::PROJECT).join("Cargo.lock")).await?,
            ))
        } else {
            let revision = server_axum::active_revision().await;
            if revision.is_empty() {
                return Err(io::Error::other("Waiting for the compiler image"));
            }
            Ok(Self::Docker(revision))
        }
    }

    pub async fn command(&self) -> io::Result<(Command, String)> {
        match self {
            Self::Local(lock) => local_command(lock).await,
            Self::Docker(rev) => docker_command(rev).await,
        }
    }
}

async fn local_command(lock: &[u8]) -> io::Result<(Command, String)> {
    // Keep the compiler's disk writes out of the editor workspace.
    let project = Path::new(env!("CARGO_MANIFEST_DIR")).join("target/analysis");
    fs::create_dir_all(project.join("src")).await?;
    for file in [
        "Cargo.toml",
        "src/main.rs",
        "src/scene.rs",
        "src/Roboto-Regular.ttf",
    ] {
        fs::copy(Path::new(TEMPLATE).join(file), project.join(file)).await?;
    }
    fs::write(project.join("Cargo.lock"), lock).await?;
    let path = project.to_string_lossy().replace('\\', "/");
    const ESCAPE: &percent_encoding::AsciiSet = &CONTROLS.add(b' ').add(b'%').add(b'#').add(b'?');
    let encoded = utf8_percent_encode(&path, ESCAPE);
    let root = format!(
        "file://{}{encoded}",
        if path.starts_with('/') { "" } else { "/" }
    );
    let mut cmd = Command::new("rust-analyzer");
    cmd.current_dir(&project)
        .env("TEMP", &project)
        .env("TMP", &project)
        .env("TMPDIR", &project)
        .env("CARGO_NET_OFFLINE", "true");
    Ok((cmd, root))
}

async fn docker_command(revision: &str) -> io::Result<(Command, String)> {
    let mut build = Command::new("docker");
    build
        .kill_on_drop(true)
        .args([
            "build",
            "--quiet",
            "--target",
            "analyzer",
            "--build-arg",
            &format!("VELLO_MAIN={revision}"),
            "-t",
            "learn-vello-analyzer",
            TEMPLATE,
        ])
        .stdout(Stdio::null());
    if !timeout(Duration::from_secs(300), build.status())
        .await??
        .success()
    {
        return Err(io::Error::other("Cannot build the analyzer image"));
    }

    let mut cmd = Command::new("docker");
    cmd.args([
        "run",
        "--rm",
        "-i",
        "--network=none",
        "--read-only",
        "--tmpfs",
        "/tmp:rw,nosuid,nodev,noexec,size=192m,mode=1777",
        "--cpus=1",
        "--cpu-shares=256",
        "--memory=2g",
        "--memory-swap=2g",
        "--pids-limit=256",
        "--cap-drop=ALL",
        "--security-opt=no-new-privileges",
        "--log-driver=none",
    ]);
    if let Some(runtime) = std::env::var_os("VELLO_DOCKER_RUNTIME") {
        cmd.arg("--runtime").arg(runtime);
    }
    cmd.arg("learn-vello-analyzer");
    Ok((cmd, "file:///playground".into()))
}
