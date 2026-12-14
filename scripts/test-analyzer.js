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
let offline = false;
page.on('pageerror', error => errors.push(error.message));
page.on('console', msg => { if (msg.type() === 'error') console.error(msg.text()); });
await page.context().route('**/*', route => {
  const request = route.request();
  const url = new URL(request.url());
  if (!offline && request.method() === 'GET' && url.origin === origin &&
      !['/analysis', '/compile'].includes(url.pathname)) return route.continue();
  errors.push(request.method() + ' ' + url.pathname);
  return route.abort();
});

async function edit(source, command) {
  await page.keyboard.press('Escape');
  await page.evaluate(async ({ source, command }) => {
    const { editor } = await import('/editor.js?v=3');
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
  await page.locator('.language', { hasText: /^rust-analyzer$/ }).waitFor({ timeout: 120000 });
  await page.context().setOffline(true);
  offline = true;
  page.setDefaultTimeout(10000);
  console.log('Browser tools ready in', ((performance.now() - start) / 1000).toFixed(2), 'seconds. Network disabled.');
  const orbit = await page.evaluate(async () => (await import('/editor.js?v=3')).editor.getValue());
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
  await page.waitForFunction(async () => (await import('/editor.js?v=3')).editor.getPosition().lineNumber === 4);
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
  await page.waitForFunction(async () => (await import('/editor.js?v=3')).editor.getValue().includes('use vello_gpu::kurbo::Rect;'));
  console.log('Auto-import');
  assert.deepEqual(errors, []);
} catch (error) {
  console.error(errors, await page.locator('.language, .monaco-hover:visible, .parameter-hints-widget.visible, .suggest-widget.visible').allTextContents());
  throw error;
} finally {
  await browser.close();
}
