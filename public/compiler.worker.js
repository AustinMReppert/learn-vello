import { WASI, Directory, Fd, File, OpenFile, PreopenDirectory, threadSource } from './vendor/wasi.js';
import { download, root } from './toolchain.js';

const target = 'wasm32-unknown-unknown';
const text = new TextEncoder();
const pool = [];
const threadURL = URL.createObjectURL(new Blob([threadSource], { type: 'text/javascript' }));
let toolchain;

// These three files can exceed the browser's per-entry HTTP cache limit.
// Only persist immutable, content-addressed tools, never sources or results.
async function openCache(files) {
  try {
    const store = await caches.open('vello-compiler');
    const keep = new Set(files.map(file => new URL(root + file, location).href));
    for (const request of await store.keys()) {
      if (!keep.has(request.url)) await store.delete(request);
    }
    return store;
  } catch {
    // Private browsing or site storage settings can disable Cache Storage.
  }
}

async function unpack(pack, cache) {
  const bytes = await (await download(pack.file, cache)).arrayBuffer();
  const files = new Map();
  let offset = 0;
  for (const [name, length] of pack.files) {
    const file = new File([], { readonly: true });
    file.data = new Uint8Array(bytes, offset, length);
    files.set(name, file);
    offset += length;
  }
  if (offset !== bytes.byteLength) throw new Error('Incomplete compiler library download.');
  return files;
}

async function load() {
  const cfg = await (await download('manifest.json')).json();
  const cache = await openCache([cfg.rustc, cfg.sysroot.file, cfg.deps.file]);
  const [rustc, bindgen, std, deps, font] = await Promise.all([
    WebAssembly.compileStreaming(download(cfg.rustc, cache)),
    WebAssembly.compileStreaming(download(cfg.bindgen)),
    unpack(cfg.sysroot, cache),
    unpack(cfg.deps, cache),
    download(cfg.font).then(response => response.arrayBuffer()),
  ]);
  const dir = (name, contents) => new Directory([[name, contents]]);
  const sysroot = dir('rustlib', dir(target, dir('lib', new Directory(std))));
  const args = ['rustc', '--edition=2024', '--target', target, '--sysroot', '/sysroot',
    '-Cpanic=abort', '-Ccodegen-units=1', '-Cstrip=debuginfo', '-L', 'dependency=/deps',
    '--remap-path-prefix=/work=src', '/work/main.rs', '-o', '/work/scene.wasm'];
  for (const name of ['playground', 'vello_gpu', 'glifo', 'skrifa', 'wasm_bindgen', 'web_sys']) {
    const lib = [...deps.keys()].find(file => file === 'lib' + name + '.rlib' ||
      file.startsWith('lib' + name + '-') && file.endsWith('.rlib'));
    if (!lib) throw new Error('Missing browser library ' + name);
    args.push('--extern', name + '=/deps/' + lib);
  }
  return { rustc, bindgen, sysroot, deps, font, args, main: text.encode(cfg.source), revision: cfg.revision };
}

// Keep workers warm for edits, but discard each build's heap and virtual files.
function runCompiler(module, wasi) {
  const memory = new WebAssembly.Memory({ initial: 3072, maximum: 65536, shared: true });
  wasi.initialize({ exports: { memory } });
  return new Promise((resolve, reject) => {
    let next = 0;
    const active = new Set();
    const timeout = setTimeout(() => finish(null, 'Browser compiler timed out.'), 60000);
    function finish(code, error) {
      clearTimeout(timeout);
      // A compiler error or process exit can leave helper threads waiting.
      for (const worker of active) worker.terminate();
      active.clear();
      if (error) reject(new Error(error));
      else resolve(code);
    }
    function spawn(arg) {
      const id = next++;
      const sync = new Int32Array(new SharedArrayBuffer(8));
      const worker = pool.pop() ?? new Worker(threadURL, { type: 'module' });
      active.add(worker);
      worker.onerror = event => finish(null, event.message || 'Rust compiler thread failed.');
      worker.onmessage = ({ data }) => {
        if (!active.has(worker)) return;
        try {
          if (data.name) {
            sync[1] = data.name === 'spawn' ? spawn(data.args[0]) : wasi.wasiImport[data.name](...data.args);
            Atomics.store(sync, 0, 1);
            Atomics.notify(sync, 0);
            return;
          }
          active.delete(worker);
          worker.onmessage = worker.onerror = null;
          pool.push(worker);
          if (!data.done) finish(data.exit, data.error);
        } catch (error) {
          finish(null, error.message);
        }
      };
      worker.postMessage({ module, memory, sync, id, arg });
      return id;
    }
    spawn();
  });
}

async function compile(source) {
  toolchain ??= await load();
  const { rustc, bindgen, sysroot, deps, font, main, args, revision } = toolchain;
  postMessage({ status: 'Compiling' });
  const work = new PreopenDirectory('/work', [
    ['main.rs', new File(main)], ['scene.rs', new File(text.encode(source))],
    ['Roboto-Regular.ttf', new File(font)],
  ]);
  const chunks = [];
  class Output extends Fd {
    fd_write(bytes) {
      chunks.push(bytes);
      return { ret: 0, nwritten: bytes.length };
    }
  }
  const fds = () => [new OpenFile(new File([])), new Output(), new Output(), work];
  const wasi = new WASI(args, ['RUSTC_SYSROOT=/sysroot', 'RUST_MIN_STACK=16777216', 'TMPDIR=/tmp', 'PWD=/work'], [
    ...fds(), new PreopenDirectory('/sysroot', [['lib', sysroot]]),
    new PreopenDirectory('/tmp', []), new PreopenDirectory('/deps', deps),
  ], { debug: false });
  let exit = await runCompiler(rustc, wasi).catch(async error => {
    throw new Error((await new Blob(chunks).text()) + error.message);
  });
  if (exit === 0) {
    const bindings = new WASI(['browser-bindgen'], [], fds(), { debug: false });
    exit = bindings.start(new WebAssembly.Instance(bindgen, { wasi_snapshot_preview1: bindings.wasiImport }));
  }
  const stderr = await new Blob(chunks).text();
  if (exit !== 0) return { revision, success: false, stderr };
  const files = work.dir.contents;
  const js = new TextDecoder().decode(files.get('preview.js').data);
  const wasm = files.get('preview_bg.wasm').data;
  return { revision, success: true, stderr, code: { js, wasm } };
}

self.onmessage = async ({ data }) => {
  try {
    const result = await compile(data);
    postMessage({ result }, result.success ? [result.code.wasm.buffer] : []);
  } catch (error) {
    postMessage({ error: error.message });
  }
};
