import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

// Publish only the current toolchain, excluding raw files, Brotli sidecars
// and previous builds that may still be present in the local development tree.
const output = resolve('target/pages');
const tools = resolve('public/vendor/rust');
const destination = join(output, 'vendor/rust');
const manifest = JSON.parse(readFileSync(join(tools, 'manifest.json'), 'utf8'));
if (existsSync(output)) {
  assert.equal(realpathSync(output), output, 'Unexpected Pages output location');
  rmSync(output, { recursive: true });
}
cpSync(resolve('public'), output, {
  recursive: true,
  filter: path => !path.endsWith(join('vendor', 'rust')),
});
mkdirSync(destination, { recursive: true });
for (const file of ['rustc-LICENSE', 'rustc-THIRD-PARTY-NOTICES.md', 'wasi-LICENSE-MIT', 'Roboto-LICENSE.txt']) {
  cpSync(join(tools, file), join(destination, file));
}

// Pages has no per-file Content-Encoding configuration. Store complete gzip
// files and let both browser workers decompress them as they stream in.
function compress(file) {
  assert.match(file, /^[a-z]+-[a-f0-9]{16}\.(wasm|bin|ttf)$/);
  const data = gzipSync(readFileSync(join(tools, file)), { level: 9 });
  assert(data.length < 100 * 1024 * 1024, file + ' is too large for Pages');
  writeFileSync(join(destination, file + '.gz'), data);
  console.log(file + '.gz', (data.length / 1048576).toFixed(1) + ' MiB');
  return file + '.gz';
}

for (const name of ['rustc', 'analyzer', 'bindgen', 'sources', 'font']) {
  manifest[name] = compress(manifest[name]);
}
for (const pack of [manifest.sysroot, manifest.deps]) {
  pack.file = compress(pack.file);
}
writeFileSync(join(destination, 'manifest.json'), JSON.stringify(manifest) + '\n');

// Pages caches each module independently. A new app with a cached editor can
// compile scenes while never starting rust-analyzer. Version the whole chain,
// including worker imports and the manifest, but keep the large hashed assets.
const scripts = readdirSync(output).filter(file => file.endsWith('.js')).sort();
const hash = createHash('sha256').update(JSON.stringify(manifest));
for (const file of [...scripts, 'style.css', 'docs/docs.css', 'preview.html']) {
  hash.update(readFileSync(join(output, file)));
}
const version = hash.digest('hex').slice(0, 16);
const pages = readdirSync(output, { recursive: true }).filter(file => file.endsWith('.html'));
for (const file of [...pages, ...scripts]) {
  const path = join(output, file);
  const source = readFileSync(path, 'utf8');
  const versioned = source.replace(
    /(["'](?:\.?\/[\w.-]+\.js|\/style\.css|\/docs\/docs\.css|\/preview\.html|manifest\.json))(?:\?v=\d+)?(?=["'])/g,
    '$1?v=' + version,
  );
  if (versioned !== source) writeFileSync(path, versioned);
}
