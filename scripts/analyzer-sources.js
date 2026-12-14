import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';

const toolchain = '+1.98.1';
const run = (cmd, ...args) => execFileSync(cmd, [toolchain, ...args], {
  encoding: 'utf8', maxBuffer: 16 * 1024 * 1024,
}).trim();
const localPath = (base, file) => relative(base, file).replaceAll('\\', '/');
const isSource = path => path.endsWith('.rs') && !isAbsolute(path) &&
  !/(^|\/)(\.\.|tests?|test_helpers|examples?|benches)(\/|\.rs$)/.test(path);

function sources(base, paths) {
  return [...new Set(paths.filter(isSource))].sort().map(path =>
    [path, readFileSync(join(base, path), 'utf8').replaceAll('\r\n', '\n')]);
}

// Cargo's dep-info lists the exact modules compiled for the target. This
// includes read-fonts' generated Rust and only the enabled web-sys bindings.
function crateFiles(dir, artifacts, base, lib) {
  const root = localPath(base, lib.src_path);
  for (const artifact of artifacts) {
    if (!artifact.startsWith(lib.name + '-')) continue;
    const paths = readFileSync(join(dir, artifact), 'utf8').split(/\r?\n/)
      .filter(line => line.endsWith('.rs:'))
      .map(line => localPath(base, line.slice(0, -1).replaceAll('\\ ', ' ')));
    if (paths.includes(root)) return sources(base, paths);
  }
  throw new Error('Missing target dep-info for ' + lib.name);
}

function standardLibrary() {
  const library = join(run('rustc', '--print', 'sysroot'), 'lib', 'rustlib', 'src', 'rust', 'library');
  const names = ['core', 'alloc', 'std'];
  return names.map((name, index) => {
    const base = join(library, name);
    const paths = readdirSync(join(base, 'src'), { recursive: true })
      .map(path => 'src/' + path.replaceAll('\\', '/'))
      .filter(path => name !== 'std' || !/^src\/(sys\/|os\/(?!mod\.rs|raw\/))/.test(path));
    return {
      name, root: 'src/lib.rs', edition: '2024', files: sources(base, paths),
      deps: names.slice(0, index).map(dep => [dep, dep]), features: [],
    };
  });
}

export function analyzerSources(manifest, target) {
  const { packages, resolve: graph } = JSON.parse(run('cargo', 'metadata', '--locked',
    '--format-version', '1', '--manifest-path', manifest, '--filter-platform', target));
  const nodes = new Map(graph.nodes.map(node => [node.id, node]));
  const libs = new Map();
  for (const pkg of packages) {
    const lib = pkg.targets.find(t => t.kind.includes('lib') || t.kind.includes('rlib'));
    if (lib) libs.set(pkg.id, { ...lib, base: dirname(pkg.manifest_path) });
  }
  const dir = resolve(dirname(manifest), '../build', target, 'debug/deps');
  const artifacts = readdirSync(dir).filter(file => file.endsWith('.d'))
    .map(file => [file, statSync(join(dir, file)).mtimeMs])
    .sort((a, b) => b[1] - a[1]).map(([file]) => file);

  // Skip the shader compiler, SIMD kernels and math/future implementations
  // behind the rendering API. They are still linked by the full compiler.
  const internal = new Set(['vello_gpu_shaders', 'fearless_simd', 'libm', 'futures_util']);
  const crates = new Map();
  // Visit direct dependencies first so the scene's versions win name collisions.
  const pending = new Set([graph.root]);
  for (const id of pending) {
    const lib = libs.get(id);
    if (id !== graph.root && crates.has(lib.name)) continue;
    const node = nodes.get(id);
    const deps = [];
    for (const dep of node.deps) {
      const child = libs.get(dep.pkg);
      if (!child || internal.has(child.name) || !dep.dep_kinds.some(kind => kind.kind === null)) continue;
      pending.add(dep.pkg);
      deps.push([dep.name, child.name]);
    }
    if (id === graph.root) continue;
    crates.set(lib.name, {
      name: lib.name, root: localPath(lib.base, lib.src_path), edition: lib.edition,
      files: crateFiles(dir, artifacts, lib.base, lib), deps, features: node.features,
    });
  }
  return [...standardLibrary(), ...crates.values()];
}
