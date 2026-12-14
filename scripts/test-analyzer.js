// Exercise the same Monaco commands and browser workers as the live editor.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const origin = process.env.SITE_ORIGIN || 'http://127.0.0.1:5001';
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--enable-webgl'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
const modules = new Map();
let editor;
let offline = false;
page.on('pageerror', error => errors.push(error.message));
page.on('console', msg => { if (msg.type() === 'error') console.error(msg.text()); });
await page.context().route('**/*', route => {
  const request = route.request();
  const url = new URL(request.url());
  modules.set(url.pathname, url.searchParams.get('v'));
  if (!offline && request.method() === 'GET' && url.origin === origin &&
      !['/analysis', '/compile'].includes(url.pathname)) return route.continue();
  errors.push(request.method() + ' ' + url.pathname);
  return route.abort();
});

async function edit(source, command) {
  await page.keyboard.press('Escape');
  await editor.evaluate((editor, { source, command }) => {
    const offset = source.indexOf('§');
    editor.setValue(source.replace('§', ''));
    editor.setPosition(editor.getModel().getPositionAt(offset));
    editor.focus();
    if (command) editor.trigger('keyboard', command, {});
  }, { source, command });
}

const hover = page.locator('.monaco-hover:visible');
const suggestions = page.locator('.suggest-widget.visible .monaco-list-row');
const swatch = `struct Swatch(f64);
impl Swatch {
    /// Scale the swatch intensity before drawing.
    fn tint_for_preview(&self, scale: f64) -> f64 { self.0 * scale }
}
pub fn draw(_scene: &mut vello_gpu::Scene) {
    let palette = Some(Swatch(0.5));
    let chosen = palette.as_ref().unwrap();
    chosen.ti§nt_for_preview(0.5);
}`;

try {
  const start = performance.now();
  await page.goto(origin);
  await page.locator('#status[data-state=success]').waitFor({ timeout: 120000 });
  // Use the editor the page loaded. Importing a fixed URL can create a second
  // Monaco instance and hide a stale editor or rust-analyzer module.
  editor = await page.evaluateHandle(async () => (await import('/vendor/monaco.js')).editor.getEditors()[0]);
  const orbit = await editor.evaluate(editor => editor.getValue());
  await edit(orbit.replace('    let paint', '    scene.§\n    let paint'));
  await page.locator('#suggest').click();
  await suggestions.filter({ hasText: /^fill\(/ }).first().waitFor({ timeout: 120000 });
  await suggestions.filter({ hasText: /^stroke\(/ }).first().waitFor();
  console.log('Scene suggestions before the next let statement');
  await page.locator('.language', { hasText: /^rust-analyzer$/ }).waitFor({ timeout: 120000 });
  if (await page.evaluate(() => Boolean(navigator.serviceWorker.controller))) {
    const version = modules.get('/app.js');
    assert.match(version, /^[a-f0-9]{16}$/);
    for (const file of ['/workspace.js', '/editor.js', '/rust.js', '/analyzer.worker.js', '/vendor/rust/manifest.json']) {
      assert.equal(modules.get(file), version, 'Mixed Pages versions for ' + file);
    }
  }
  await page.context().setOffline(true);
  offline = true;
  page.setDefaultTimeout(10000);
  console.log('Browser tools ready in', ((performance.now() - start) / 1000).toFixed(2), 'seconds. Network disabled.');
  await edit(orbit.replace('scene.fill', 'scene.fi§ll'), 'editor.action.showHover');
  await hover.filter({ hasText: 'Fill a shape.' }).first().waitFor();
  console.log('Vello hover documentation');
  await edit(orbit.replace('Rect::new(0.0, ', 'Rect::new(0.0, §'), 'editor.action.triggerParameterHints');
  await page.locator('.parameter-hints-widget.visible').filter({ hasText: 'y0' }).waitFor();
  console.log('Kurbo parameter hints');
  await edit('pub fn draw(scene: &mut vello_gpu::Scene) { scene§ }');
  await page.keyboard.type('.fi');
  await suggestions.filter({ hasText: /^fill\(/ }).first().waitFor();
  console.log('Automatic method completion during typing');
  await edit(swatch, 'editor.action.showHover');
  await hover.filter({ hasText: 'Scale the swatch intensity' }).first().waitFor();
  await page.keyboard.press('Escape');
  await page.keyboard.press('F12');
  await page.waitForFunction(editor => editor.getPosition().lineNumber === 4, editor);
  console.log('User-defined Rust hover and go to definition');

  const partial = swatch.replace('ti§nt_for_preview(0.5)', 'ti§');
  for (const name of ['preview', 'export']) {
    await edit(partial.replace('preview', name), 'editor.action.triggerSuggest');
    await suggestions.filter({ hasText: 'tint_for_' + name }).first().waitFor();
    if (name === 'export') assert.equal(await suggestions.filter({ hasText: 'tint_for_preview' }).count(), 0);
  }
  console.log('Completion for changing, incomplete Rust code');
  await edit('pub fn draw(s: &mut vello_gpu::Scene) { let r = Rect§; }', 'editor.action.triggerSuggest');
  const rect = suggestions.filter({ hasText: 'vello_gpu::kurbo::Rect' }).first();
  await rect.dblclick();
  await page.waitForFunction(editor => editor.getValue().includes('use vello_gpu::kurbo::Rect;'), editor);
  console.log('Auto-import');
  // Hold the real import request until after acceptance to exercise a slow
  // worker without depending on CPU speed or an arbitrary timeout.
  const release = await page.evaluateHandle(() => {
    const send = Worker.prototype.postMessage;
    const pending = [];
    Worker.prototype.postMessage = function (...args) {
      if (args[0]?.request?.feature === 'resolve') pending.push(() => send.apply(this, args));
      else send.apply(this, args);
    };
    return () => {
      Worker.prototype.postMessage = send;
      for (const resume of pending) resume();
      return pending.length;
    };
  });
  await edit('pub fn draw(s: &mut vello_gpu::Scene) { let r = §; }');
  await page.keyboard.type('Rect');
  await page.locator('.suggest-widget.visible .monaco-list-row.focused').filter({ hasText: 'vello_gpu::kurbo::Rect' }).waitFor();
  await page.keyboard.press('Tab');
  await page.keyboard.type('::');
  assert.ok(await release.evaluate(resume => resume()));
  await page.waitForFunction(editor => editor.getValue().includes('use vello_gpu::kurbo::Rect;'), editor);
  assert.match(await editor.evaluate(editor => editor.getValue()), /let r = Rect::;/);
  console.log('Auto-import after accepting and continuing to type');
  assert.deepEqual(errors, []);
} catch (error) {
  console.error(errors, await page.locator('.language, .monaco-hover:visible, .parameter-hints-widget.visible, .suggest-widget.visible').allTextContents());
  throw error;
} finally {
  await browser.close();
}
