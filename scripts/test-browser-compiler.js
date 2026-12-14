// Run against the local site with Chrome installed. Pass --all to build every example.
import assert from 'node:assert/strict';
import { randomInt } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const origin = process.env.SITE_ORIGIN || 'http://127.0.0.1:5001';
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--enable-webgl'],
});
const page = await browser.newPage({
  viewport: { width: 1360, height: 900 },
  deviceScaleFactor: 1,
});
const failures = [];
const downloads = new Set();
let offline = false;
page.on('pageerror', error => failures.push(error.message));
await page.context().route('**/*', route => {
  const request = route.request();
  const url = new URL(request.url());
  if (/^\/vendor\/rust\/(rustc|std|vello)-[a-f0-9]+\.(wasm|bin)(\.gz)?$/.test(url.pathname)) {
    if (downloads.has(url.pathname)) failures.push('Repeated toolchain download ' + url.pathname);
    downloads.add(url.pathname);
  }
  if (request.method() === 'GET' && url.origin === origin && !['/compile', '/analysis'].includes(url.pathname)) {
    if (!offline) return route.continue();
    // Chrome retries the favicon on a hash change even while offline.
    if (request.resourceType() === 'other' && url.pathname === '/logo.svg') return route.abort();
  }
  failures.push(request.method() + ' ' + url.pathname);
  return route.abort('blockedbyclient');
});

async function setOffline(value) {
  if (value) {
    await page.locator('.language', { hasText: /^rust-analyzer$/ }).waitFor({ timeout: 120_000 });
  }
  offline = value;
  await page.context().setOffline(value);
}

async function finished(label, expected = 'success') {
  const status = page.locator('#status[data-state="success"], #status[data-state="error"]');
  try {
    await status.waitFor({ timeout: 120_000 });
  } catch (error) {
    console.error(label, await page.locator('#status').textContent(), await page.locator('#console').textContent(), failures);
    throw error;
  }
  const log = await page.locator('#console').textContent();
  assert.deepEqual(failures, [], label + ' failed with static files alone\n' + failures.join('\n'));
  assert.equal(await status.getAttribute('data-state'), expected, label + '\n' + log);
  console.log(label, await status.textContent());
  return log;
}

async function edit(code) {
  await page.evaluate(async source => {
    const [editor] = (await import('/vendor/monaco.js')).editor.getEditors();
    editor.setValue(source);
  }, code);
}

async function readCode() {
  await page.locator('#source .view-line').first().waitFor();
  await page.locator('#reset:enabled').waitFor();
  return page.evaluate(async () => (await import('/vendor/monaco.js')).editor.getEditors()[0].getValue());
}

async function run(label, code) {
  await edit(code);
  await page.locator('#run').click();
  return finished(label);
}

// Read the composited preview. WebGL can discard the drawing buffer after presenting.
async function checkBars(red) {
  const png = await page.frameLocator('#output iframe').locator('canvas').screenshot();
  const pixels = await page.evaluate(async data => {
    const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0));
    const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0);
    return [[40, 110], [40, 124], [96, 55], [96, 100], [162, 55]].map(
      ([x, y]) => [...ctx.getImageData(x, y, 1, 1).data]
    );
  }, png.toString('base64'));
  const white = [255, 255, 255, 255];
  const ink = [red, 80, 158, 255];
  assert.deepEqual(pixels, [white, ink, white, ink, ink]);
}

// Vary the source and expected pixels on every run, independent of bundled examples.
const red = randomInt(1, 125);
const bars = `use vello_gpu::{FillDraw, Scene, kurbo::Rect, peniko::Color};

pub fn draw(scene: &mut Scene) {
    let red: u8 = ${red};
    let heights = [1_u8, 2, 3].map(|n| n * n);
    for (column, height) in heights.into_iter().enumerate() {
        let x = 20.0 + column as f64 * 64.0;
        let y = 130.0 - f64::from(height) * 12.0;
        let rect = Rect::new(x, y, x + 48.0, 130.0);
        scene.fill(FillDraw::new(rect, Color::from_rgb8(red, 80, 158)));
    }
}`;

try {
  await page.goto(origin);
  await finished('Playground');
  assert.equal(downloads.size, 3);
  await page.evaluate(async () => {
    const [editor] = (await import('/vendor/monaco.js')).editor.getEditors();
    editor.setPosition({ lineNumber: 12, column: 9 });
  });
  await page.selectOption('#example', 'circle');
  await finished('Switch to Circle');
  // Playwright routing disables the HTTP cache. All edits, diagnostics,
  // rendering and retries must now work from the assets already in memory.
  await setOffline(true);
  await page.selectOption('#example', 'orbit');
  await finished('Return to Orbit offline');
  assert.equal(await page.locator('#status').textContent(), 'Reused build');
  assert.equal(await page.locator('#position').textContent(), 'Ln 12, Col 9');
  await edit(bars);
  await finished('Playground automatic build');
  await checkBars(red);
  await page.locator('#share').click();
  await page.locator('#share-dialog').waitFor();
  const shared = await page.locator('#share-url').inputValue();
  await page.keyboard.press('Escape');
  await page.evaluate(async () => {
    const [editor] = (await import('/vendor/monaco.js')).editor.getEditors();
    const match = editor.getModel().findMatches('u8 = ', false, false, true, null, false, 1)[0];
    const start = match.range.endColumn;
    const end = editor.getModel().getLineMaxColumn(4) - 1;
    editor.setSelection({ startLineNumber: 4, startColumn: start, endLineNumber: 4, endColumn: end });
    editor.focus();
  });
  await page.keyboard.type('127', { delay: 60 });
  await finished('Keyboard input');
  await checkBars(127);

  // Edit again during a running build. Its stale result must never replace
  // the last good preview, even when the next build reports an error.
  const changed = bars.replace(`u8 = ${red}`, `u8 = ${red + 128}`);
  const invalid = bars.replace(`u8 = ${red}`, 'u8 = "invalid"');
  await edit(changed);
  // Poll each frame so a quick compile can't fall between locator retries.
  await page.waitForFunction(() => document.querySelector('#run').disabled);
  await edit(invalid);
  const log = await finished('Rust diagnostic', 'error');
  assert.match(log, /error\[E0308\]: mismatched types/);
  assert.match(log, /scene\.rs:4:/);
  assert.ok(await page.locator('#loading').isHidden());
  assert.ok(await page.locator('#reload').isDisabled());
  await checkBars(127);
  const markers = await page.evaluate(async () => {
    const monaco = await import('/vendor/monaco.js');
    const [editor] = monaco.editor.getEditors();
    return monaco.editor.getModelMarkers({ owner: 'rustc', resource: editor.getModel().uri })
      .map(marker => marker.startLineNumber);
  });
  assert.ok(markers.includes(4), 'Missing compiler error in Monaco');

  await edit(changed);
  await finished('Recovery after edit');
  await checkBars(red + 128);

  if (process.argv.includes('--all')) {
    const directory = new URL('../public/examples/', import.meta.url);
    const files = readdirSync(directory, { recursive: true }).filter(file => file.endsWith('.rs'));
    for (const file of files.sort()) {
      await run(file, readFileSync(new URL(file, directory), 'utf8'));
    }
    console.log('Rendered', files.length, 'bundled examples.');
  }

  // Switch while compiling. The browser must retain its offline toolchain.
  await edit(bars + '\n// pending build');
  await page.waitForFunction(() => document.querySelector('#run').disabled);
  // A shared scene, including any edits to it, requires one explicit Run.
  await page.evaluate(link => { location.hash = new URL(link).hash; }, shared);
  await page.locator('#status[data-state="idle"]').waitFor();
  await edit(changed);
  await page.waitForTimeout(500); // Longer than the edit debounce.
  assert.equal(await page.locator('#status').getAttribute('data-state'), 'idle');
  assert.equal(await page.locator('#output iframe').count(), 0);
  await page.locator('#run').click();
  await finished('Shared scene after Run');
  await checkBars(red + 128);
  await edit(bars);
  await finished('Shared scene automatic build');
  await checkBars(red);

  await setOffline(false);
  await page.goto(origin + '/docs/scene/fill.html');
  await finished('Docs');
  const split = page.locator('.splitter');
  const initial = (await page.locator('.editor').boundingBox()).width;
  await split.press('ArrowLeft');
  assert.ok((await page.locator('.editor').boundingBox()).width < initial);
  await split.press('Enter');
  assert.equal((await page.locator('.editor').boundingBox()).width, initial);
  await page.keyboard.press('/');
  await page.keyboard.type('Scene::push_clip');
  assert.deepEqual(await page.locator('#docs-results a').allTextContents(), ['push_clip']);
  await page.keyboard.press('Escape');
  assert.ok(await page.locator('#docs-pages').isVisible());
  await setOffline(true);
  await edit(bars);
  await finished('Docs automatic build');
  await checkBars(red);
  await page.evaluate(async () => {
    const [editor] = (await import('/vendor/monaco.js')).editor.getEditors();
    const offset = editor.getValue().indexOf('scene.fill') + 'scene.fi'.length;
    editor.setPosition(editor.getModel().getPositionAt(offset));
    editor.focus();
    editor.trigger('keyboard', 'editor.action.showHover', {});
  });
  await page.locator('.monaco-hover:visible').filter({ hasText: 'Fill a shape.' }).first().waitFor();
  await setOffline(false);

  // The last playground edit was made during a build. Neither the shared
  // scene nor the docs editor should have replaced it.
  await page.goto(origin);
  assert.equal(await readCode(), bars + '\n// pending build');
  await page.selectOption('#example', 'circle');
  const circle = await readCode();
  await edit('');
  await page.reload();
  assert.equal(await readCode(), '');
  assert.equal(await page.locator('#example').inputValue(), 'circle');
  await page.locator('#reset').click();
  await page.reload();
  assert.equal(await readCode(), circle);
  await page.selectOption('#example', 'orbit');
  assert.equal(await readCode(), bars + '\n// pending build');
  console.log('Playground drafts, selection and per-example Reset survive reload');
  assert.deepEqual(failures, []);
  console.log('Passed browser compilation checks with local GET requests only.');
} finally {
  await browser.close();
}
