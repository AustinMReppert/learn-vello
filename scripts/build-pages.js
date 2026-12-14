import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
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
  const data = gzipSync(readFileSync(join(tools, file)));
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
