import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { brotliCompressSync, constants } from 'node:zlib';
import { macroMetadata } from '../compiler/browser/macro-metadata.js';
import { analyzerSources } from './analyzer-sources.js';

const target = 'wasm32-unknown-unknown';
const toolchain = '1.98.1';
const rustcPackage = 'node_modules/@ai-ecoverse/wasi-rustc';
const output = 'public/vendor/rust';
const project = resolve('target/browser/project');
const manifest = join(project, 'Cargo.toml');
const run = (cmd, args, options = {}) => execFileSync(cmd, args, {
  encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 16 * 1024 * 1024, ...options,
}).trim();
const sha256 = data => createHash('sha256').update(data).digest('hex');

mkdirSync(output, { recursive: true });
mkdirSync(join(project, 'src'), { recursive: true });

// Resolve upstream once per static toolchain build. Never modify the checked-in lock.
const revision = run('git', ['ls-remote', '--exit-code', 'https://github.com/linebender/vello.git', 'refs/heads/main']).split(/\s/)[0];
assert.match(revision, /^[a-f0-9]{40}$/);
console.log('Building browser libraries for Vello ' + revision);
for (const file of ['Cargo.toml', 'Cargo.lock', 'src/lib.rs', 'src/main.rs', 'src/scene.rs']) {
  const data = readFileSync('compiler/base/' + file);
  const dest = join(project, file);
  if (!existsSync(dest) || !readFileSync(dest).equals(data)) writeFileSync(dest, data);
}
const lock = join(project, 'Cargo.lock');
if (!readFileSync(lock, 'utf8').includes('branch=main#' + revision)) {
  run('cargo', ['+' + toolchain, 'update', '--manifest-path', manifest, '-p', 'vello_gpu', '--precise', revision]);
}
const cargoHome = resolve(process.env.CARGO_HOME || join(homedir(), '.cargo'));
const cargo = run('cargo', ['+' + toolchain, 'build', '--manifest-path', manifest, '--locked', '--lib',
  '--target', target, '--message-format=json-render-diagnostics'], {
  env: {
    ...process.env,
    CARGO_ENCODED_RUSTFLAGS: ['--remap-path-prefix=' + process.cwd() + '=/site',
      '--remap-path-prefix=' + cargoHome + '=/cargo'].join('\x1f'),
    CARGO_TARGET_DIR: resolve('target/browser/build'),
    CARGO_PROFILE_DEV_OPT_LEVEL: '2',
  }
});
const libs = new Map();
for (const line of cargo.split('\n')) {
  const item = JSON.parse(line);
  if (item.reason !== 'compiler-artifact') continue;
  if (item.target.kind.includes('proc-macro')) {
    const binary = item.filenames.find(path => /\.(dll|dylib|so)$/.test(path));
    const { name, data } = macroMetadata(readFileSync(binary));
    // Host macros do not inherit target rustflags. Redact Cargo's absolute
    // path without shifting source-map offsets in their binary metadata.
    const prefix = Buffer.from(cargoHome);
    for (let i = data.indexOf(prefix); i !== -1; i = data.indexOf(prefix, i + prefix.length)) {
      data.fill(47, i, i + prefix.length);
    }
    libs.set(name, data);
  } else {
    for (const file of item.filenames) {
      if (file.endsWith('.rlib') && file.replaceAll('\\', '/').includes('/' + target + '/')) {
        libs.set(basename(file), readFileSync(file));
      }
    }
  }
}

const sysroot = run('rustc', ['+' + toolchain, '--target', target, '--print', 'target-libdir']);
const std = new Map();
// wasm32-unknown-unknown std has separate metadata and object archives. Exclude
// the test harness, native plugin API and unused host backtrace dependencies.
for (const file of readdirSync(sysroot)) {
  if (/^lib(test|proc_macro|getopts|sysroot|gimli|object|addr2line|memchr|rustc_std_workspace_std)-/.test(file)) continue;
  if (/\.(rlib|rmeta)$/.test(file)) std.set(file, readFileSync(join(sysroot, file)));
}

const rustupHome = resolve(process.env.RUSTUP_HOME || join(homedir(), '.rustup'));
function buildWasiTool(name, flags = []) {
  const dir = 'compiler/browser/' + name;
  run('cargo', ['+stable', 'build', '--locked', '--release', '--target', 'wasm32-wasip1',
    '--manifest-path', dir + '/Cargo.toml', '--target-dir', dir + '/target'], {
    env: {
      ...process.env,
      CARGO_ENCODED_RUSTFLAGS: [...flags, '--remap-path-prefix=' + rustupHome + '=/rustup',
        '--remap-path-prefix=' + cargoHome + '=/cargo', '--remap-path-prefix=' + process.cwd() + '=/site'].join('\x1f'),
    }
  });
  return dir;
}
const bindgen = buildWasiTool('bindgen');
// RA normally drops syntax trees on a background thread. This WASI module
// has its own browser worker and must run all Salsa operations on one thread.
const analyzer = buildWasiTool('analyzer', ['--cfg=no_salsa_async_drops', '-Clink-arg=-zstack-size=16777216']);
const compiler = readFileSync(rustcPackage + '/bin/rustc.wasm');
// The WASI port and rustup use commit 48a229cea. The port appends
// " (built from a source tarball)" to CFG_VERSION. Normalize only the length
// of that literal used for crate metadata. Keep rustc's version checks intact.
assert.equal(sha256(compiler), '7fd87263b969ea907aff9876860ba6adfad226dbe2fc62237f62cfd524935a53');
const version = '1.98.1 (48a229cea 2026-09-01)';
assert(run('rustc', ['+' + toolchain, '--version']).startsWith('rustc ' + version));
const lengthOffset = 788591;
assert.equal(compiler[lengthOffset], (version + ' (built from a source tarball)').length);
compiler[lengthOffset] = version.length;

function asset(name, data, extension) {
  const file = name + '-' + sha256(data).slice(0, 16) + '.' + extension;
  const path = join(output, file);
  if (!existsSync(path) || !existsSync(path + '.br')) {
    const compressed = brotliCompressSync(data, { params: { [constants.BROTLI_PARAM_QUALITY]: 8 } });
    writeFileSync(path, data);
    writeFileSync(path + '.br', compressed);
    console.log(file, (compressed.length / 1048576).toFixed(1) + ' MiB compressed');
  }
  return file;
}

// Store each file once. The worker creates views into the downloaded bytes.
function pack(name, files) {
  // Cargo reports parallel builds out of order. Keep identical library sets
  // byte-for-byte cacheable when rebuilding the site's static assets.
  const entries = [...files].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  return {
    file: asset(name, Buffer.concat(entries.map(([, data]) => data)), 'bin'),
    files: entries.map(([path, data]) => [path, data.length]),
  };
}
const result = {
  revision,
  rustc: asset('rustc', compiler, 'wasm'),
  analyzer: asset('analyzer', readFileSync(analyzer + '/target/wasm32-wasip1/release/browser_analyzer.wasm'), 'wasm'),
  sources: asset('sources', Buffer.from(JSON.stringify(analyzerSources(manifest, target))), 'bin'),
  bindgen: asset('bindgen', readFileSync(bindgen + '/target/wasm32-wasip1/release/browser-bindgen.wasm'), 'wasm'),
  sysroot: pack('std', std),
  deps: pack('vello', libs),
  source: readFileSync('compiler/base/src/main.rs', 'utf8'),
  font: asset('roboto', readFileSync('compiler/base/src/Roboto-Regular.ttf'), 'ttf'),
};
for (const file of ['LICENSE', 'THIRD-PARTY-NOTICES.md']) {
  copyFileSync(join(rustcPackage, file), join(output, 'rustc-' + file));
}
copyFileSync('node_modules/@bjorn3/browser_wasi_shim/LICENSE-MIT', join(output, 'wasi-LICENSE-MIT'));
copyFileSync('compiler/base/src/Roboto-LICENSE.txt', join(output, 'Roboto-LICENSE.txt'));
writeFileSync(join(output, 'manifest.json'), JSON.stringify(result) + '\n');
