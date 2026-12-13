# Vello GPU Playground

[Playground](https://learn-vello.com/) · [Docs](https://learn-vello.com/docs/) · [Draw text](https://learn-vello.com/docs/text.html)

This playground is not an official Linebender project.

Edit a Rust function in [Monaco](https://github.com/microsoft/monaco-editor) and see it draw on a full-size canvas. The server compiles scenes to WebAssembly with [vello_gpu on main](https://github.com/linebender/vello/tree/main/vello_gpu). Vello’s WebGL2 backend runs in the browser.

## Start the site

Use Git, stable Rust, Node.js 20 or newer, and a browser with WebGL2 hardware acceleration. From the project root, run `npm ci` once. This bundles the editor into `public/vendor/`. Use `npm run build` to rebuild it. Changes to the rest of `public/` only need a refresh.

For isolated builds, use Docker with Linux containers. The server prepares the compiler image on the first run. You can prebuild it with `bash compiler/build.sh`.

```sh
cargo run --locked --manifest-path ui/Cargo.toml
```

The Docker backend runs two builds at a time. Up to four more can wait for 15 seconds. Each scene gets one CPU, 2 GiB of memory and 30 seconds to compile. Preparing dependencies for a new Vello commit happens separately. To use [gVisor](https://gvisor.dev/docs/user_guide/quick_start/docker/), install its Docker runtime and set `VELLO_DOCKER_RUNTIME=runsc` on the server.

For trusted local code, you can instead build directly on the host.

```sh
rustup target add wasm32-unknown-unknown
rustup component add rust-analyzer rust-src
cargo install --locked --version 0.2.130 wasm-bindgen-cli
cargo run --locked --manifest-path ui/Cargo.toml -- --local
```

Local mode binds to loopback. Only compile code you trust in this mode. Source can use Rust macros to read files accessible to the compiler. Do not publish this mode through a tunnel or proxy.

Open [the playground](http://127.0.0.1:5001/) and select Orbit, Sunset, Circle or Text. The first build prepares dependencies. Press **Run** or **Ctrl+Enter** (**⌘+Enter** on macOS) to compile an edit. **Ctrl+Space** suggests Vello methods, types and Rust names. **Download** saves the current `scene.rs`. The [docs examples](http://127.0.0.1:5001/docs/) automatically rebuild after you pause typing.

## IntelliSense

The first compile starts rust-analyzer for the playground and docs. Wait for **rust-analyzer** in the editor footer. Hover over a function to read its Rust documentation, type a dot or press **Ctrl+Space** for completions, and use **F12** to jump to definitions in your scene. Parameter hints follow nested calls. The editor also shows diagnostics as you type. Press **Run** for the full compiler check.

Live analysis sends the current scene to the playground server as you edit. Click **rust-analyzer** to pause or resume analysis. Compilation is independent, including automatic builds on documentation pages. Shared scenes wait for **Run** before either operation. With `--local`, analysis runs on your machine.

In Docker mode, the server builds the `analyzer` image from the compiler’s resolved lockfile and the WebAssembly target. One warm container runs without network access or host mounts, with a read-only root filesystem, one CPU and a 2 GiB memory limit. The server serializes requests, supplies each source in full and clears the open document after each query. Completion details are recomputed from the requesting editor’s snapshot. Build scripts and procedural macros are disabled during analysis, so generated APIs may be incomplete.

Run `node scripts/test-analyzer.js` with the loopback server running to check IntelliSense against all four examples, an unsaved custom type and interleaved edits from two editors.

## Measuring performance

Choose **Stats** in the preview to redraw at the browser’s animation rate. The panel follows Vello’s [WebGL example](https://github.com/linebender/vello/blob/main/vello_gpu/examples/native_webgl/src/lib.rs). Click its header to expand or collapse the timing table. It shows average, 95th percentile and maximum times over the last 120 samples. Hover over a row for details. Resizing the preview resets the measurements. Turn Stats off to stop continuous rendering.

CPU time covers building the scene and submitting it to WebGL2. GPU execution overlaps CPU work and requires `EXT_disjoint_timer_query_webgl2`. Shader readiness is a one-time browser measurement. The time next to **Console** includes the server request and download.

## Sharing a scene

In the playground, select **Share** and then **Copy link**. The URL contains a compressed snapshot of the current Rust source, including edits you haven't run. Anyone with the link can read it. The playground sends the code to the compiler when the recipient presses **Run**. For scenes larger than 64 KiB, use **Download**.

## Tracking Vello

Each compile checks the current commit on Linebender’s `main` branch using `git ls-remote`. Open **Console** after a build to see the exact commit. Both modes refresh Vello in a private copy of the lockfile. The Docker image builds dependencies once per revision using BuildKit cache mounts. Each worker then invokes `rustc` and `wasm-bindgen` offline. Local mode uses Cargo directly.

The Docker server caches successful builds of the four bundled examples in memory until the revision changes. Edited scenes stay out of this cache. For an unchanged scene, the tab sends the last successful revision in `X-Vello-Revision`. A 204 response lets it reuse the module already in memory. Rebuild the server after changing bundled examples to refresh the embedded sources.

The server needs access to GitHub. If it cannot resolve or build the current commit, it reports an error. Upstream API changes can require edits to the examples or renderer.

## Draw a scene

```rust
use vello_gpu::kurbo::Rect;
use vello_gpu::peniko::Color;
use vello_gpu::{FillDraw, Scene};

pub fn draw(scene: &mut Scene) {
    let rect = Rect::new(24.0, 24.0, 180.0, 130.0);
    scene.fill(FillDraw::new(rect, Color::from_rgb8(95, 73, 235)));
}
```

The [renderer](compiler/base/src/main.rs) resets a scene sized in device pixels and calls `draw` when the preview starts or resizes. It reuses the WebGL2 context and GPU resources. Each successful rebuild loads a new sandboxed preview. Open **Console** for compiler and renderer errors.

To draw text, take a second argument, `resources: &mut vello_gpu::Resources`. The [Text example](public/examples/text.rs) uses Skrifa to position simple Latin glyphs in Roboto and fills them with `scene.glyph_run`. See the [editable walkthrough](http://127.0.0.1:5001/docs/text.html) for details.

The [Axum server](ui/src) accepts `POST /compile` with one JSON field, `code`. The source becomes `src/scene.rs` alongside the fixed entry point and [manifest](compiler/base/Cargo.toml). The Docker backend uses the Rust Playground coordinator and worker with network access disabled during compilation.

## Deployment

The [systemd timer](deploy/learn-vello-deploy.timer) checks the public `main` branch about once a minute. The [deployment script](deploy/deploy.sh) builds the editor, server and compiler in isolation and tests a scene before switching releases. It checks all four examples and restores the previous release on failure. The public [version file](https://learn-vello.com/version.txt) identifies the last healthy commit.

[GitHub Actions](https://github.com/AustinMReppert/learn-vello/actions) verifies the live commit, public pages and compiler after a push to `main`. The workflow uses no secrets. Running the workflow manually repeats verification. To roll back, revert the change on `main`. Changes to the installed deployment script and systemd units require a separate administrator update.

## License

Based on [Rust Playground](https://github.com/rust-lang/rust-playground), dual licensed under [MIT](LICENSE-MIT) and [Apache 2.0](LICENSE-APACHE).

The bundled [Roboto Regular](compiler/base/src/Roboto-Regular.ttf) font comes from Vello’s example assets and is distributed under the [Apache 2.0 license](compiler/base/src/Roboto-LICENSE.txt).
