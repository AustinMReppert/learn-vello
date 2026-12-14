import { WASI, ConsoleStdout, OpenFile, File } from './vendor/wasi.js';
import { download } from './toolchain.js';

const encoder = new TextEncoder();
const decoder = new TextDecoder();
let api;
let diagnostic = '';

function write(bytes) {
  const ptr = api.input(bytes.length);
  new Uint8Array(api.memory.buffer, ptr, bytes.length).set(bytes);
}

async function initialize() {
  const cfg = await (await download('manifest.json')).json();
  const output = () => ConsoleStdout.lineBuffered(line => { diagnostic += line + '\n'; });
  const wasi = new WASI(['rust-analyzer'], [], [new OpenFile(new File([])), output(), output()], { debug: false });
  const [{ instance }, sources] = await Promise.all([
    WebAssembly.instantiateStreaming(download(cfg.analyzer), { wasi_snapshot_preview1: wasi.wasiImport }),
    download(cfg.sources).then(response => response.arrayBuffer()),
  ]);
  wasi.initialize(instance);
  api = instance.exports;
  write(new Uint8Array(sources));
  api.initialize_project();
  // The database indexes dependencies lazily. Warm its method lookup before
  // reporting readiness so the first typed dot doesn't wait for indexing.
  const prefix = 'fn draw(scene: &mut vello_gpu::Scene) { scene.';
  analyze({ feature: 'completion', code: prefix + ' }', line: 0, character: prefix.length });
  return cfg.revision;
}

function analyze(request) {
  write(encoder.encode(JSON.stringify(request)));
  const ptr = api.analyze();
  const bytes = new Uint8Array(api.memory.buffer, ptr, api.output_len());
  return JSON.parse(decoder.decode(bytes));
}

self.onmessage = ({ data: { id, request } }) => {
  try {
    postMessage({ id, result: analyze(request) });
  } catch (error) {
    postMessage({ error: diagnostic || error.message });
  }
};
initialize().then(revision => postMessage({ revision }))
  .catch(error => postMessage({ error: diagnostic || error.message }));
