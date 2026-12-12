//! One serialized, warm language server. Only the fixed scene.rs is editable.
//! Never accept client-supplied LSP messages, file paths, commands or URIs.
mod workspace;

use crate::ADDRESS;
use axum::{
    Json,
    extract::State,
    http::{HeaderMap, StatusCode, header},
};
use serde::Deserialize;
use serde_json::{Value, json};
use std::{io, process::Stdio, time::Duration};
use tokio::{
    io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader},
    process::{Child, ChildStdin, ChildStdout},
    sync::{Mutex, Semaphore},
    time::timeout,
};
use workspace::Workspace;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
enum Feature {
    Prepare,
    Hover,
    Completion,
    Resolve,
    SignatureHelp,
    Definition,
    Diagnostic,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Request {
    feature: Feature,
    #[serde(default)]
    code: String,
    #[serde(default)]
    line: u32,
    #[serde(default)]
    character: u32,
    completion: Option<Value>,
}

const BUSY: (StatusCode, &str) = (
    StatusCode::SERVICE_UNAVAILABLE,
    "Rust analysis is unavailable. Try again shortly.",
);
static SERVER: Mutex<Option<Analyzer>> = Mutex::const_new(None);

pub async fn query(
    State(local): State<bool>,
    headers: HeaderMap,
    Json(request): Json<Request>,
) -> Result<Json<Value>, (StatusCode, &'static str)> {
    let host = headers.get(header::HOST).and_then(|h| h.to_str().ok());
    let origin = headers.get(header::ORIGIN).and_then(|h| h.to_str().ok());
    let loopback = host == Some(ADDRESS) && origin == Some(&format!("http://{ADDRESS}"));
    let site = host == Some("learn-vello.com") && origin == Some("https://learn-vello.com");
    if !(loopback || !local && site) {
        return Err((StatusCode::FORBIDDEN, "Use the playground."));
    }
    if request.code.len() > 256 * 1024 {
        return Err((
            StatusCode::PAYLOAD_TOO_LARGE,
            "Scene too large for analysis.",
        ));
    }

    // Bound waiting work. A disconnected client drops its queued request, but
    // an in-flight LSP response must finish before another tab can use stdin.
    static CAPACITY: Semaphore = Semaphore::const_new(24);
    let _permit = CAPACITY.try_acquire().map_err(|_| BUSY)?;
    let guard = SERVER.lock().await;
    tokio::spawn(async move { run(guard, local, Some(request)).await })
        .await
        .map_err(io::Error::other)
        .and_then(|r| r)
        .map(Json)
        .map_err(|e| {
            eprintln!("Rust analysis unavailable: {e}");
            BUSY
        })
}

// Called once per compiler image change. Indexing must never delay compilation.
pub fn warm() {
    tokio::spawn(async {
        if let Err(e) = run(SERVER.lock().await, false, None).await {
            eprintln!("Could not warm rust-analyzer: {e}");
        }
    });
}

async fn run(
    mut slot: tokio::sync::MutexGuard<'_, Option<Analyzer>>,
    local: bool,
    request: Option<Request>,
) -> io::Result<Value> {
    if !local
        || slot.is_none()
        || matches!(&request, Some(r) if matches!(r.feature, Feature::Prepare))
    {
        let workspace = Workspace::current(local).await?;
        if slot.as_ref().is_none_or(|s| s.workspace != workspace) {
            drop(slot.take());
            *slot = Some(Analyzer::start(workspace).await?);
        }
    }
    let Some(request) = request else {
        return Ok(Value::Null);
    };
    let mut server = slot.take().unwrap();
    let result = timeout(Duration::from_secs(10), server.request(request)).await??;
    *slot = Some(server);
    Ok(result)
}

struct Analyzer {
    _process: Child,
    input: ChildStdin,
    output: BufReader<ChildStdout>,
    workspace: Workspace,
    uri: String,
    version: u32,
    id: u64,
}

impl Analyzer {
    async fn start(workspace: Workspace) -> io::Result<Self> {
        let (mut cmd, root) = workspace.command().await?;
        let mut child = cmd
            .kill_on_drop(true)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()?;
        let mut s = Self {
            input: child.stdin.take().unwrap(),
            output: BufReader::new(child.stdout.take().unwrap()),
            _process: child,
            workspace,
            uri: format!("{root}/src/scene.rs"),
            version: 1,
            id: 0,
        };
        timeout(Duration::from_secs(100), s.initialize(root)).await??;
        eprintln!("rust-analyzer is ready");
        Ok(s)
    }

    async fn initialize(&mut self, root: String) -> io::Result<()> {
        self.call("initialize", json!({
            "processId": null,
            "rootUri": root,
            "workspaceFolders": [{"uri": root, "name":"playground"}],
            "capabilities": {
                "experimental": {"serverStatusNotification":true},
                "textDocument": {
                    "completion":{"completionItem":{
                        "snippetSupport":true, "labelDetailsSupport":true,
                        "documentationFormat":["markdown"],
                        "resolveSupport":{"properties":["additionalTextEdits", "documentation", "detail"]}
                    }},
                    "hover":{"contentFormat":["markdown"]},
                    "signatureHelp":{"signatureInformation":{"documentationFormat":["markdown"],"parameterInformation":{"labelOffsetSupport":true}}},
                    "diagnostic":{}
                }
            },
            "initializationOptions": {
                "linkedProjects":["Cargo.toml"],
                "cargo":{"target":"wasm32-unknown-unknown","allTargets":false,
                    "extraArgs":["--offline","--locked"],"buildScripts":{"enable":false}},
                "procMacro":{"enable":false}, "checkOnSave":false,
                "numThreads":2, "cachePriming":{"enable":true,"numThreads":1},
                "diagnostics":{"experimental":{"enable":true}},
                "hover":{"links":{"enable":false},"memoryLayout":{"enable":false},"actions":{"enable":false}},
                "completion":{"limit":100,"callable":{"snippets":"add_parentheses"}}
            }
        })).await?;
        self.notify("initialized", json!({})).await?;
        self.notify(
            "textDocument/didOpen",
            json!({"textDocument":{
                "uri":self.uri,"languageId":"rust","version":1,"text":""
            }}),
        )
        .await?;
        loop {
            let message = self.receive().await?;
            if message["method"] == "experimental/serverStatus"
                && message["params"]["quiescent"] == true
            {
                if message["params"]["health"] == "error" {
                    return Err(io::Error::other("Cannot load Rust workspace"));
                }
                break;
            }
        }
        // A quiescent server can still have failed to load the dependency graph.
        let sample = "pub fn draw(s: &mut vello_gpu::Scene) {}";
        let hover = self
            .request(Request {
                feature: Feature::Hover,
                code: sample.into(),
                line: 0,
                character: sample.find("Scene").unwrap() as u32,
                completion: None,
            })
            .await?;
        if !hover["contents"]["value"]
            .as_str()
            .is_some_and(|v| v.contains("vello_gpu"))
        {
            return Err(io::Error::other("Cannot resolve vello_gpu::Scene"));
        }
        Ok(())
    }

    async fn change(&mut self, code: &str) -> io::Result<()> {
        self.version += 1;
        self.notify(
            "textDocument/didChange",
            json!({
                "textDocument":{"uri":self.uri,"version":self.version},
                "contentChanges":[{"text":code}]
            }),
        )
        .await
    }

    async fn request(&mut self, req: Request) -> io::Result<Value> {
        let method = match req.feature {
            Feature::Prepare => return Ok(json!({"ready":true})),
            Feature::Completion | Feature::Resolve => "textDocument/completion",
            Feature::Hover => "textDocument/hover",
            Feature::SignatureHelp => "textDocument/signatureHelp",
            Feature::Definition => "textDocument/definition",
            Feature::Diagnostic => "textDocument/diagnostic",
        };
        self.change(&req.code).await?;
        let mut result = self
            .call(
                method,
                json!({
                    "textDocument":{"uri":self.uri},
                    "position":{"line":req.line,"character":req.character}
                }),
            )
            .await?;
        if matches!(req.feature, Feature::Resolve | Feature::Completion) {
            if result.is_array() {
                result = json!({"items":result, "isIncomplete":false});
            }
            if matches!(req.feature, Feature::Resolve) {
                // Recompute against the requesting editor's own snapshot. A
                // second visitor can never resolve a previous visitor's item.
                let found = result["items"].as_array().and_then(|items| {
                    items
                        .iter()
                        .find(|item| req.completion.as_ref() == Some(&key(item)))
                });
                result = match found {
                    Some(item) => self.call("completionItem/resolve", item.clone()).await?,
                    None => Value::Null,
                };
                if let Some(obj) = result.as_object_mut() {
                    obj.remove("data");
                }
            } else if let Some(items) = result.get_mut("items").and_then(Value::as_array_mut) {
                for item in items {
                    if !item["data"].is_null() {
                        item["data"] = key(item);
                    }
                }
            }
        }
        // Clear the overlay before releasing the lock, including after an LSP
        // error. I/O failures and timeouts discard the whole worker.
        self.change("").await?;
        if matches!(req.feature, Feature::Definition) {
            let location = if result.is_array() {
                &result[0]
            } else {
                &result
            };
            // Monaco can navigate within the scene. Never serve files from disk.
            if location["uri"]
                .as_str()
                .is_some_and(|uri| uri.eq_ignore_ascii_case(&self.uri))
            {
                return Ok(location["range"].clone());
            }
            return Ok(Value::Null);
        }
        Ok(result)
    }

    async fn call(&mut self, method: &str, params: Value) -> io::Result<Value> {
        self.id += 1;
        self.send(json!({"jsonrpc":"2.0","id":self.id,"method":method,"params":params}))
            .await?;
        loop {
            let mut msg = self.receive().await?;
            if msg["id"] != self.id {
                continue;
            }
            if !msg["error"].is_null() {
                return Ok(Value::Null);
            }
            return Ok(msg["result"].take());
        }
    }

    async fn notify(&mut self, method: &str, params: Value) -> io::Result<()> {
        self.send(json!({"jsonrpc":"2.0","method":method,"params":params}))
            .await
    }

    async fn send(&mut self, value: Value) -> io::Result<()> {
        let body = value.to_string();
        self.input
            .write_all(format!("Content-Length: {}\r\n\r\n{body}", body.len()).as_bytes())
            .await?;
        self.input.flush().await
    }

    async fn receive(&mut self) -> io::Result<Value> {
        loop {
            let mut length = None;
            loop {
                let mut line = String::new();
                if self.output.read_line(&mut line).await? == 0 {
                    return Err(io::Error::other("language server exited"));
                }
                if line.trim().is_empty() {
                    break;
                }
                if let Some(n) = line.strip_prefix("Content-Length:") {
                    length = n.trim().parse::<usize>().ok();
                }
            }
            let size = length
                .filter(|n| *n <= 8 * 1024 * 1024)
                .ok_or_else(|| io::Error::other("invalid LSP length"))?;
            let mut body = vec![0; size];
            self.output.read_exact(&mut body).await?;
            let msg: Value = serde_json::from_slice(&body)?;
            if msg["method"].is_null() || msg["id"].is_null() {
                return Ok(msg);
            }
            // No editor-side commands, file watching, or arbitrary workspace reads.
            self.send(json!({"jsonrpc":"2.0","id":msg["id"],"error":{"code":-32601,"message":"Unsupported client request"}})).await?;
        }
    }
}

fn key(item: &Value) -> Value {
    json!([item["label"], item["kind"], item["labelDetails"]])
}
