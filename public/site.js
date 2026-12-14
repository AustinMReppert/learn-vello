const docs = document.body.classList.contains('docs');
const brand = '<img src="/logo.svg" alt="" width="33" height="33">Vello GPU';
const playgroundLink = `
  <a href="/" aria-label="Playground">
    <svg viewBox="0 0 24 24"><path d="m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16"/></svg><span>Playground</span>
  </a>`;
const docsLink = `<a href="/docs/" aria-label="Vello GPU documentation">
        <svg viewBox="0 0 24 24"><path d="M12 6C10 4.6 5.9 4 2 5v14c3.9-1 8-.4 10 1 2-1.4 6.1-2 10-1V5c-3.9-1-8-.4-10 1Zm0 0v14"/></svg><span>Docs</span>
      </a>`;

document.querySelector('.site-header').innerHTML = `
  <div>
    ${docs
      ? `<a class="brand" href="/docs/">${brand} <span>Docs</span></a>`
      : `<h1><a class="brand" href="/">${brand} <span>Playground</span></a></h1>`}
    <small>Not an official Linebender project.</small>
  </div>
  <nav aria-label="Resources">
    ${docs ? playgroundLink : docsLink}
    <a href="https://github.com/linebender/vello/tree/main/vello_gpu" target="_blank" rel="noopener" aria-label="Vello GPU on GitHub">
      <svg viewBox="0 0 24 24" class="filled"><path d="M12 .9a11.35 11.35 0 0 0-3.59 22.12c.57.1.78-.25.78-.55v-2.11c-3.16.69-3.83-1.34-3.83-1.34-.52-1.31-1.27-1.66-1.27-1.66-1.03-.71.08-.7.08-.7 1.14.08 1.74 1.18 1.74 1.18 1.02 1.75 2.67 1.25 3.32.95.1-.74.4-1.24.72-1.53-2.52-.28-5.17-1.26-5.17-5.61 0-1.24.44-2.26 1.17-3.05-.12-.29-.5-1.45.12-3.01 0 0 .96-.31 3.12 1.16a10.78 10.78 0 0 1 5.68 0c2.16-1.47 3.11-1.16 3.11-1.16.62 1.56.24 2.72.12 3.01.73.79 1.17 1.81 1.17 3.05 0 4.36-2.65 5.32-5.18 5.61.41.35.77 1.04.77 2.11v3.1c0 .31.21.66.78.55A11.35 11.35 0 0 0 12 .9Z"/></svg><span>GitHub</span>
    </a>
    <span class="separator"></span>
    <button id="theme" class="icon" aria-label="Toggle dark theme" title="Toggle theme" aria-pressed="false">
      <svg viewBox="0 0 24 24" class="moon"><path d="M20.8 13A9 9 0 0 1 11 3.2 9 9 0 1 0 20.8 13Z"/></svg>
      <svg viewBox="0 0 24 24" class="sun"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></svg>
    </button>
  </nav>`;

if (docs) {
  if (document.querySelector('pre code.language-rust')) import('/vendor/prism-rust.js');

  const nav = document.querySelector('.docs-nav');
  const chevron = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  nav.innerHTML = `
    <button type="button" class="docs-toggle" aria-expanded="false" aria-controls="docs-links">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18M3 12h18M3 19h18"/></svg>
      Browse docs ${chevron}
    </button>
    <div id="docs-links">
      <label class="docs-filter">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
        <input type="search" aria-label="Filter docs" placeholder="Filter docs" autocomplete="off"
          aria-keyshortcuts="/" aria-controls="docs-results" enterkeyhint="go" spellcheck="false">
        <kbd aria-hidden="true">/</kbd>
      </label>
      <div role="status"></div>
      <div id="docs-results" class="docs-list" hidden></div>
      <div id="docs-pages" class="docs-list">
      <a href="/docs/">Overview</a>
      <a href="/docs/installation.html">Installation</a>
      <div class="docs-group">
        <a href="/docs/scene.html">Scene</a>
        <button type="button" class="icon" aria-label="Scene drawing methods" aria-controls="scene-methods">${chevron}</button>
      </div>
      <div id="scene-methods" class="docs-children" role="group" aria-label="Scene drawing methods">
        <a href="/docs/scene/fill.html">fill</a>
        <a href="/docs/scene/stroke.html">stroke</a>
        <a href="/docs/scene/fill_blurred_rounded_rect.html">fill_blurred_rounded_rect</a>
        <a href="/docs/scene/glyph_run.html">glyph_run</a>
        <a href="/docs/scene/push_clip.html">push_clip</a>
        <a href="/docs/scene/pop_clip.html">pop_clip</a>
        <a href="/docs/scene/push_layer.html">push_layer</a>
        <a href="/docs/scene/pop_layer.html">pop_layer</a>
      </div>
      <a href="/docs/shapes.html">Shapes</a>
      <a href="/docs/transforms.html">Transforms</a>
      <div class="docs-group">
        <a href="/docs/paint.html">Paint</a>
        <button type="button" class="icon" aria-label="Paint topics" aria-controls="paint-topics">${chevron}</button>
      </div>
      <div id="paint-topics" class="docs-children" role="group" aria-label="Paint topics">
        <a href="/docs/paint/colors.html">Colors</a>
        <a href="/docs/paint/linear-gradients.html">Linear gradients</a>
        <a href="/docs/paint/radial-gradients.html">Radial gradients</a>
        <a href="/docs/paint/sweep-gradients.html">Sweep gradients</a>
        <a href="/docs/paint/gradient-stops.html">Gradient stops</a>
        <a href="/docs/paint/extend-modes.html">Extend modes</a>
        <a href="/docs/paint/paint-transforms.html">Paint transforms</a>
      </div>
      <a href="/docs/strokes.html">Strokes</a>
      <a href="/docs/images.html">Images</a>
      <a href="/docs/text.html">Text</a>
      <a href="/docs/compositing.html">Compositing</a>
      <a href="/docs/filters.html">Filters</a>
      <a href="/docs/performance.html">Performance</a>
      </div>
    </div>`;

  const path = location.pathname.replace(/index\.html$/, '');
  if (path === '/docs/' && location.hash === '#text') location.replace('/docs/text.html');
  const current = [...nav.querySelectorAll('a')].find(link => link.pathname === path);
  current?.setAttribute('aria-current', 'page');

  for (const heading of nav.querySelectorAll('.docs-group')) {
    const button = heading.querySelector('button');
    const children = document.getElementById(button.getAttribute('aria-controls'));
    function expand(open) {
      button.setAttribute('aria-expanded', open);
      children.hidden = !open;
    }
    expand(heading.contains(current) || children.contains(current));
    button.onclick = () => expand(children.hidden);
  }

  const menu = nav.querySelector('.docs-toggle');
  menu.onclick = () => menu.setAttribute('aria-expanded', menu.getAttribute('aria-expanded') !== 'true');
  const filter = nav.querySelector('input');
  const pages = nav.querySelector('#docs-pages');
  const results = nav.querySelector('#docs-results');
  const status = nav.querySelector('[role="status"]');
  // Index once, including collapsed groups. Scene::push_clip and "push clip" both work.
  const normalize = value => value.toLowerCase().replace(/[\s_:./()-]/g, '');
  const index = [...pages.querySelectorAll('a')].map(link => {
    const group = link.closest('.docs-children');
    const parent = group?.previousElementSibling.querySelector('a').textContent ?? '';
    return { link, name: normalize(parent + link.textContent) };
  });

  function filterPages() {
    const query = normalize(filter.value);
    pages.hidden = !!query;
    results.hidden = !query;
    results.replaceChildren();
    if (!query) {
      status.textContent = '';
      return;
    }
    // Reuse the real destinations without changing disclosure state while searching.
    for (const { link, name } of index) {
      if (name.includes(query)) results.append(link.cloneNode(true));
    }
    const count = results.childElementCount;
    if (!count) results.textContent = 'No matching pages or methods.';
    status.textContent = count ? `${count} ${count === 1 ? 'result' : 'results'}` : results.textContent;
    results.scrollTop = 0;
  }
  filter.addEventListener('input', filterPages);

  document.addEventListener('keydown', event => {
    if (event.key !== '/' || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey ||
        event.isComposing || event.target.isContentEditable || document.body.classList.contains('expanded') ||
        event.target.closest('input, textarea, select, #source, dialog')) return;
    event.preventDefault();
    if (menu.offsetWidth) menu.setAttribute('aria-expanded', 'true');
    filter.focus();
    filter.select();
  });
  nav.addEventListener('keydown', event => {
    if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    const onFilter = event.target === filter;
    if (event.key === 'Escape' && filter.value && event.target !== menu) {
      event.preventDefault();
      filter.value = '';
      filterPages();
      filter.focus();
    } else if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true' && menu.offsetWidth) {
      event.preventDefault();
      menu.setAttribute('aria-expanded', 'false');
      menu.focus();
    } else if (!results.hidden && (onFilter || results.contains(event.target))) {
      if (event.key === 'Enter' && onFilter) {
        event.preventDefault();
        results.firstElementChild?.click();
      } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const next = event.key === 'ArrowDown'
          ? (onFilter ? results.firstElementChild : event.target.nextElementSibling)
          : (onFilter ? results.lastElementChild : event.target.previousElementSibling);
        (next ?? filter).focus();
      }
    }
  });
}

const theme = document.querySelector('#theme');
const systemTheme = matchMedia('(prefers-color-scheme: dark)');
let preference;
try { preference = localStorage.getItem('theme'); } catch { /* Storage disabled. */ }

function applyTheme() {
  const dark = preference === 'dark' || (preference !== 'light' && systemTheme.matches);
  document.documentElement.classList.toggle('dark', dark);
  theme.setAttribute('aria-pressed', dark);
  theme.dispatchEvent(new Event('change'));
}

applyTheme();
systemTheme.addEventListener('change', applyTheme);
window.addEventListener('storage', event => {
  if (event.key !== 'theme' && event.key !== null) return;
  preference = event.newValue;
  applyTheme();
});
theme.onclick = () => {
  preference = document.documentElement.classList.contains('dark') ? 'light' : 'dark';
  applyTheme();
  try { localStorage.setItem('theme', preference); } catch { /* Storage disabled. */ }
};
