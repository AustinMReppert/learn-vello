# Vello GPU Playground

[Playground](https://learn-vello.com/) · [Docs](https://learn-vello.com/docs/) · [Draw text](https://learn-vello.com/docs/text.html)

This playground is not an official Linebender project.

Edit a Rust function in [Monaco](https://github.com/microsoft/monaco-editor) and see it draw on a WebGL2 canvas. Rust compilation, linking, binding generation and IntelliSense run in browser workers. The [web server](ui/src/main.rs) serves static files.

The playground saves your edits in this browser, separately for each example and shared link. **Reset** clears the current draft and restores the original code. Clearing site data removes all drafts. Edits in the docs last only for the current page.

## Start the site

Use Git, rustup, Node.js 20 or newer and a desktop browser with WebGL2 and shared WebAssembly memory. From the project root, run

```sh
rustup toolchain install stable --profile minimal --target wasm32-wasip1
rustup toolchain install 1.98.1 --profile minimal --target wasm32-unknown-unknown --component rust-src
npm ci
npm run build:compiler
cargo run --locked --manifest-path ui/Cargo.toml
```

Open [the playground](http://127.0.0.1:5001/) or an [editable docs example](http://127.0.0.1:5001/docs/scene/fill.html). Both recompile 300 ms after you pause typing. **Run** or **Ctrl+Enter** (**⌘+Enter** on macOS) starts a build immediately. The previous preview stays visible until a new scene renders successfully. **Download** saves the current `scene.rs`.

The first build of the site takes several minutes. `npm ci` bundles the editor and WASI runtime. Use `npm run build` after changing those bundles. Run `npm run build:compiler` to refresh the compiler, renderer, analyzer or Vello dependencies. Other changes in `public/` need only a refresh.

## Browser requirements

Serve the site over HTTPS or loopback. The page and workers need the following response headers for Rust's shared memory. The included server sets both. On GitHub Pages the editor registers a [service worker](public/isolation.worker.js) to add the headers and reloads once on first use. Allow service workers to compile there.

```http
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

The first download for the toolchain and analyzer is about 100 MiB on GitHub Pages (gzip) or 77 MiB on the local server (Brotli). The browser can keep the three largest files in Cache Storage across visits (about 300 MiB uncompressed). Only versioned compiler assets go into this cache. An active tab can use over 1 GiB of memory. Once the preview and analyzer have loaded, editing that scene works offline. Opening another page or loading a new example can still require static files.

## IntelliSense

The [rust-analyzer IDE library](compiler/browser/analyzer) runs in a separate worker with a persistent database. It indexes the standard library, Vello and their dependencies from the same build used by the compiler. Wait for **rust-analyzer** in the editor footer. Hover for Rust documentation, type a dot or press **Ctrl+Space** for completions, and press **F12** to jump to a definition in your scene. Parameter hints follow the active call. Click the footer label to stop or restart analysis.

The analyzer reads the current editor buffer even while it contains errors. The compiler supplies diagnostics after each build. The available crates come from the [playground manifest](compiler/base/Cargo.toml). User code cannot add dependencies or run native procedural macro plugins. Some generated APIs may be missing from completions.

With the site running and Chrome installed, run the browser checks from a second terminal. Both tests block network access after loading the static assets.

```sh
npm run test:analyzer
npm run test:browser -- --all
cargo test --locked --manifest-path ui/Cargo.toml
```

## Measuring performance

Choose **Stats** in the preview to redraw at the browser’s animation rate. The panel follows Vello’s [WebGL example](https://github.com/linebender/vello/blob/main/vello_gpu/examples/native_webgl/src/lib.rs). Click its header to expand or collapse the timing table. It shows average, 95th percentile and maximum times over the last 120 samples. Hover over a row for details. Resizing the preview resets the measurements. Turn Stats off to stop continuous rendering.

CPU time covers building the scene and submitting it to WebGL2. GPU execution overlaps CPU work and requires `EXT_disjoint_timer_query_webgl2`. Shader readiness is a one-time browser measurement. The time next to **Console** measures local build time, including toolchain setup on the first run. It excludes the typing delay and first frame.

## Sharing a scene

In the playground, select **Share** and then **Copy link**. The URL contains a compressed snapshot of the current Rust source, including edits you haven't run. Anyone with the link can read it. For scenes larger than 64 KiB, use **Download**.

Opening a shared link automatically compiles and runs the scene in your browser. If you have a saved draft for that link, it runs instead. **Reset** restores and runs the original snapshot. Only open links you trust. An infinite loop in a scene can freeze the preview or tab.

## Tracking Vello

The [asset build](scripts/build-compiler.js) resolves [Vello main](https://github.com/linebender/vello) once per build and updates a private copy of the lockfile. Rerun it to pick up a newer commit. Open **Console** after a scene builds to see its exact revision. Edits use the bundled revision and require no GitHub access.

The site build precompiles the renderer and dependencies as Rust libraries. Each edit compiles the scene and [entry point](compiler/base/src/main.rs) with the WebAssembly port of rustc, then runs [wasm-bindgen](compiler/browser/bindgen) against the result. All compiler files live in memory. The WASI rustc and rustup toolchains must match. Version-specific code normalizes their version strings and extracts [macro metadata](compiler/browser/macro-metadata.js) from prebuilt dependencies. Check both when updating Rust.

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

The [renderer](compiler/base/src/lib.rs) resets a scene sized in device pixels and calls `draw` when the preview starts or resizes. It reuses the WebGL2 context and GPU resources. Each successful rebuild loads a new sandboxed preview. Open **Console** for compiler and renderer errors.

To draw text, take a second argument, `resources: &mut vello_gpu::Resources`. The [Text example](public/examples/text.rs) uses Skrifa to position simple Latin glyphs in Roboto and fills them with `scene.glyph_run`. See the [editable walkthrough](http://127.0.0.1:5001/docs/text.html) for details.

## Deployment

[GitHub Actions](.github/workflows/deploy.yml) builds the site on pushes to `main` and manual runs. It runs Chrome checks against the static files and deploys `target/pages` to GitHub Pages. The [live version](https://learn-vello.com/version.txt) identifies the deployed commit. Use a manual run to rebuild against the latest Vello revision.

In the repository's Pages settings, use **GitHub Actions** as the source, `learn-vello.com` as the custom domain and enforce HTTPS. The site uses root-relative URLs. DNS for the apex and `www` is managed separately in Route 53.

To check the Pages build locally, run `npm run build:pages` after preparing the browser tools, then serve `target/pages` at the root of a loopback HTTP server. Set `SITE_ORIGIN` to its origin before running the browser checks.

## License

Based on [Rust Playground](https://github.com/rust-lang/rust-playground), dual licensed under [MIT](LICENSE-MIT) and [Apache 2.0](LICENSE-APACHE).

The bundled [Roboto Regular](compiler/base/src/Roboto-Regular.ttf) font comes from Vello’s example assets and is distributed under the [Apache 2.0 license](compiler/base/src/Roboto-LICENSE.txt).

The browser tools use [WASI rustc](https://www.npmjs.com/package/@ai-ecoverse/wasi-rustc), [browser_wasi_shim](https://github.com/bjorn3/browser_wasi_shim), [rust-analyzer](https://github.com/rust-lang/rust-analyzer) and [wasm-bindgen](https://github.com/wasm-bindgen/wasm-bindgen). The asset build copies the compiler and WASI runtime notices to `public/vendor/rust/`.
