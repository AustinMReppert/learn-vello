// By default, exercise local or Docker mode on loopback. --live uses only
// published examples and the synthetic scenes below.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const live = process.argv.includes('--live');
const origin = live ? 'https://learn-vello.com' : 'http://127.0.0.1:5001';
const headers = { Origin: origin, 'Content-Type': 'application/json' };
const examples = {};
const directory = new URL('../public/examples/', import.meta.url);
const files = live ? ['circle.rs', 'orbit.rs', 'sunset.rs', 'text.rs']
  : readdirSync(directory, { recursive: true }).filter(file => file.endsWith('.rs'));
for (const file of files) {
  examples[file.slice(0, -3)] = live ? await (await fetch(origin + '/examples/' + file)).text()
    : readFileSync(new URL(file, directory), 'utf8');
}
const post = (path, body) => fetch(origin + path, { method: 'POST', headers, body: JSON.stringify(body) });

async function ask(feature, source = '', completion) {
  const [before, after = ''] = source.split('§');
  const lines = before.split('\n');
  const response = await post('/analysis', {
    feature, code: before + after, line: lines.length - 1, character: lines.at(-1).length, completion,
  });
  assert.equal(response.status, 200, feature);
  return response.json();
}

const build = await post('/compile', { code: examples.circle });
assert.ok((await build.json()).success);
assert.ok((await ask('prepare')).ready);
for (const [name, source] of Object.entries(examples)) {
  const result = await ask('diagnostic', source);
  assert.deepEqual(result.items.filter(d => d.severity === 1), [], name);
}

const { orbit } = examples;
const rect = await ask('hover', orbit.replace('Rect::new', 'Rect::ne§w'));
assert.match(rect.contents.value, /kurbo/);
assert.match(rect.contents.value, /fn new\(/);
const hint = await ask('signatureHelp', orbit.replace('Rect::new(0.0, ', 'Rect::new(0.0, §'));
assert.equal(hint.activeParameter, 1);
assert.equal(hint.signatures[0].parameters.length, 4);

const scene = `struct Swatch(f64);
impl Swatch {
    /// Scale the swatch intensity before drawing.
    fn tint_for_preview(&self, scale: f64) -> f64 { self.0 * scale }
}
pub fn draw(_scene: &mut vello_gpu::Scene) {
    let palette = Some(Swatch(0.5));
    let chosen = palette.as_ref().unwrap();
    chosen.tint_for_preview(0.5);
}`;
const call = scene.replace('chosen.tint', 'chosen.ti§nt');
const first = scene.replace('chosen.tint_for_preview(0.5)', 'chosen.ti§');
const second = first.replace('tint_for_preview', 'tint_for_export');
const items = await ask('completion', first);
const method = items.items.find(item => item.filterText === 'tint_for_preview');
assert.ok(method?.data);
const other = await ask('completion', second);
assert.ok(other.items.some(item => item.filterText === 'tint_for_export'));
assert.ok(!other.items.some(item => item.filterText === 'tint_for_preview'));
assert.equal(await ask('resolve', second, method.data), null);
assert.match((await ask('resolve', first, method.data)).documentation.value, /Scale the swatch intensity/);
assert.match((await ask('hover', call)).contents.value, /Scale the swatch intensity/);
assert.equal((await ask('definition', call)).start.line, 3);
const errors = await ask('diagnostic', scene.replace('chosen.tint_for_preview', 'chosen.wrong_method'));
assert.ok(errors.items.some(d => d.message.includes('wrong_method')));

const source = 'pub fn draw(s: &mut vello_gpu::Scene) { let r = Rect§; }';
const imports = await ask('completion', source);
const choice = imports.items.find(item => item.label === 'Rect' && item.kind === 22);
const resolved = await ask('resolve', source, choice.data);
assert.ok(resolved.additionalTextEdits.some(e => e.newText.includes('vello_gpu::kurbo::Rect')));
console.log('Passed rust-analyzer checks for Vello, unsaved Rust code and auto-imports.');
