use std::{io, time::Duration};
use tokio::{process::Command, time::timeout};

pub const TEMPLATE: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../compiler/base");

// Local builds call this from a blocking worker.
pub fn main_revision() -> io::Result<String> {
    tokio::runtime::Handle::current().block_on(resolve_main())
}

// Resolve on every request, including requests for cached examples.
pub async fn resolve_main() -> io::Result<String> {
    let mut git = Command::new("git");
    git.kill_on_drop(true)
        .args([
            "ls-remote",
            "--exit-code",
            "https://github.com/linebender/vello.git",
            "refs/heads/main",
        ])
        .env("GIT_TERMINAL_PROMPT", "0")
        .env("GIT_HTTP_LOW_SPEED_LIMIT", "1")
        .env("GIT_HTTP_LOW_SPEED_TIME", "8");
    let output = timeout(Duration::from_secs(10), git.output()).await??;
    let head = String::from_utf8_lossy(&output.stdout);
    let sha = head.split_whitespace().next().unwrap_or_default();
    if !output.status.success() || sha.len() != 40 || !sha.bytes().all(|b| b.is_ascii_hexdigit()) {
        return Err(io::Error::other(
            "Cannot resolve Vello main. Check GitHub connectivity.",
        ));
    }
    Ok(sha.to_owned())
}
