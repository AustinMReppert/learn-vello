import './site.js';
import './workspace.js?v=3';
import { configureRust, editor, openExample, setEditorTheme, showDiagnostics } from './editor.js?v=3';
import { enableSharing, readScene } from './share.js';

const $ = selector => document.querySelector(selector);
const example = $('#example');
const docExample = $('#doc-example');
const liveExample = $('.workspace').dataset.example;
const exampleName = () => docExample?.value || liveExample || example.value;
const run = $('#run');
const sourceActions = document.querySelectorAll('#reset, #copy, #download, #share, #suggest');
const loading = $('#loading');
const output = $('#output');
const stats = $('#stats');
const status = $('#status');
const log = $('#console');
let original = '';
let lastSuccess;
let lastBuild;
let request;
let timer;
let queued = false;
let sharedHash = '';
let loadedHash = '';
let loadId = 0;

// Keep at most one live build running and one newer edit waiting.
if (liveExample) {
  editor.onDidChangeModelContent(() => {
    clearTimeout(timer);
    queued = false;
    setStatus('busy', 'Edited');
    timer = setTimeout(compile, 650);
  });
}

function showConsole(open) {
  log.hidden = !open;
  $('#console-toggle').setAttribute('aria-expanded', open);
}

function setStatus(state, message) {
  status.dataset.state = state;
  status.textContent = message;
}

function fail(message, detail) {
  setStatus('error', message);
  log.textContent = detail;
  showConsole(true);
  loading.hidden = Boolean(output.firstChild);
  loading.classList.add('failed');
  loading.textContent = message;
}

let showStats = false;
stats.onclick = () => {
  showStats = !showStats;
  stats.setAttribute('aria-pressed', showStats);
  stats.title = showStats ? 'Hide performance data' : 'Show performance data';
  output.firstChild?.contentWindow?.postMessage({ showStats }, '*');
};

function preview() {
  const frame = document.createElement('iframe');
  setStatus('busy', 'Starting');
  frame.title = ((docExample || example)?.selectedOptions[0].text ?? $('.workspace').dataset.title) + ' preview';
  frame.sandbox = 'allow-scripts';
  frame.addEventListener('load', () => {
    frame.contentWindow?.postMessage(lastSuccess.result.code, '*');
    if (showStats) frame.contentWindow?.postMessage({ showStats }, '*');
  }, { once: true });
  frame.src = '/preview.html';
  output.replaceChildren(frame);
  loading.hidden = false;
  loading.classList.remove('failed');
  loading.textContent = 'Starting preview…';
  $('#reload').disabled = false;
}

window.addEventListener('message', event => {
  if (!output.firstChild || event.source !== output.firstChild.contentWindow || run.disabled || timer) return;
  if (event.data?.error) {
    fail('Render failed', String(event.data.error));
    loading.hidden = false;
  } else if (event.data?.running) {
    loading.hidden = true;
    setStatus('success', lastBuild);
  }
});

async function compile() {
  if (!editor.getModel()) return;
  clearTimeout(timer);
  timer = null;
  if (request) {
    queued = true;
    return;
  }
  const model = editor.getModel();
  const version = model.getVersionId();
  request = new AbortController();
  const { signal } = request;
  const stale = () => signal.aborted || (liveExample && model.getVersionId() !== version);
  const start = performance.now();
  run.disabled = $('#reload').disabled = true;
  loading.hidden = Boolean(liveExample && output.firstChild);
  loading.classList.remove('failed', 'ready');
  loading.textContent = 'Compiling…';
  log.textContent = 'Compiling the Vello GPU scene to WebAssembly…';
  showConsole(false);
  setStatus('busy', 'Compiling');
  try {
    const code = model.getValue();
    const headers = { 'Content-Type': 'application/json' };
    if (lastSuccess?.source === code) headers['X-Vello-Revision'] = lastSuccess.result.revision;
    const response = await fetch('/compile', {
      method: 'POST',
      headers,
      body: JSON.stringify({ code }),
      signal
    });
    if (!response.ok) throw new Error(await response.text());
    const reused = response.status === 204;
    const result = reused ? lastSuccess.result : await response.json();
    if (stale()) return;
    configureRust(model, result.revision);
    showDiagnostics(model, version, result.stderr);
    const details = (result.stderr + result.stdout).trim();
    const versionInfo = 'Vello GPU · main @ ' + result.revision + '\n';
    if (!result.success) {
      fail('Build failed', versionInfo + (details || result.exitDetail));
      return;
    }
    log.textContent = versionInfo + details;
    lastBuild = (reused ? 'Reused in ' : 'Compiled in ') + ((performance.now() - start) / 1000).toFixed(2) + 's';
    lastSuccess = { source: code, result };
    preview();
  } catch (error) {
    if (!stale()) fail('Compiler unavailable', error.message);
  } finally {
    if (!signal.aborted) {
      request = null;
      run.disabled = false;
      $('#reload').disabled = !lastSuccess;
      if (queued) {
        queued = false;
        compile();
      }
    }
  }
}

async function loadExample() {
  const id = ++loadId;
  clearTimeout(timer);
  timer = null;
  request?.abort();
  request = null;
  queued = false;
  const name = exampleName();
  loading.hidden = false;
  loading.classList.remove('failed', 'ready');
  loading.textContent = 'Loading example…';
  setStatus('busy', 'Loading');
  showConsole(false);
  run.disabled = $('#reload').disabled = true;
  for (const action of sourceActions) action.disabled = true;
  editor.updateOptions({ readOnly: true });
  editor.setModel(null);
  output.replaceChildren();
  lastSuccess = undefined;
  try {
    let source;
    if (name === 'shared') {
      source = await readScene(sharedHash);
    } else {
      const response = await fetch('/examples/' + name + '.rs');
      if (!response.ok) throw new Error('Could not open the example.');
      source = await response.text();
    }
    if (id !== loadId) return;
    original = source.replaceAll('\r\n', '\n');
    openExample(name, original, name === 'shared' && loadedHash !== sharedHash);
    if ($('.steps')) connectSteps();
    for (const action of sourceActions) action.disabled = false;
    if (name === 'shared') {
      loadedHash = sharedHash;
      run.disabled = false;
      setStatus('idle', 'Ready');
      loading.classList.add('ready');
      loading.textContent = 'Review the shared code, then press Run to render it.';
      log.textContent = 'Shared scene loaded. Press Run to compile.';
      return;
    }
    compile();
  } catch (error) {
    if (id === loadId) fail(name === 'shared' ? 'Cannot open shared scene' : 'Cannot load example', error.message);
  }
}

// Match the source text so inserting lines doesn't move the lesson markers.
function connectSteps() {
  const buttons = document.querySelectorAll('.steps button');
  const highlight = editor.createDecorationsCollection();
  for (const button of buttons) {
    button.onclick = () => {
      for (const item of buttons) {
        item.setAttribute('aria-pressed', item === button);
        document.getElementById(item.getAttribute('aria-controls')).hidden = item !== button;
      }
      const [match] = editor.getModel().findMatches(button.dataset.code, false, false, true, null, false, 1);
      highlight.clear();
      if (!match) return;
      editor.revealLineInCenter(match.range.startLineNumber);
      highlight.set([{ range: match.range, options: { isWholeLine: true, className: 'guide-line' } }]);
    };
  }
  buttons[0].click();
}

docExample?.addEventListener('change', loadExample);
if (example) {
  enableSharing(editor);
  const fromLink = () => {
    if (location.hash.startsWith('#code=')) {
      sharedHash = location.hash;
      if (!example.querySelector('[value="shared"]')) example.add(new Option('Shared', 'shared'));
      example.value = 'shared';
    } else if (example.value === 'shared') {
      example.value = 'orbit';
    }
  };
  fromLink();
  window.addEventListener('hashchange', () => {
    if (example.value !== 'shared' && !location.hash.startsWith('#code=')) return;
    fromLink();
    loadExample();
  });
  example.addEventListener('change', () => {
    if (sharedHash) {
      const hash = example.value === 'shared' ? sharedHash : '';
      history.replaceState(null, '', location.pathname + location.search + hash);
    }
    loadExample();
  });
}
$('#reset').onclick = () => {
  editor.setValue(original);
  editor.setPosition({ lineNumber: 1, column: 1 });
  editor.setScrollPosition({ scrollTop: 0, scrollLeft: 0 });
  $('.steps button')?.click();
  if (exampleName() === 'shared') loadExample();
  else compile();
};
run.onclick = () => {
  compile();
  if (matchMedia('(max-width: 850px)').matches) $('.preview').scrollIntoView({ block: 'start' });
};
$('#reload').onclick = () => {
  showConsole(false);
  preview();
};
$('#console-toggle').onclick = () => showConsole(log.hidden);
$('#expand').onclick = () => {
  const expanded = document.body.classList.toggle('expanded');
  const label = expanded ? 'Restore split view' : 'Expand preview';
  $('#expand').setAttribute('aria-pressed', expanded);
  $('#expand').title = label;
  $('#expand').setAttribute('aria-label', label);
};
const syncTheme = () => setEditorTheme(document.documentElement.classList.contains('dark'));
$('#theme').addEventListener('change', syncTheme);
syncTheme();

const copy = $('#copy');
const copyIcon = copy.innerHTML;
let copyTimer;
copy.onclick = async () => {
  try {
    await navigator.clipboard.writeText(editor.getValue());
    copy.innerHTML = '<svg><use href="#check"/></svg>';
    copy.setAttribute('aria-label', 'Copied');
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => {
      copy.innerHTML = copyIcon;
      copy.setAttribute('aria-label', 'Copy code');
    }, 1500);
  } catch {
    editor.focus();
    editor.setSelection(editor.getModel().getFullModelRange());
  }
};
$('#download').onclick = () => {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([editor.getValue()], { type: 'text/plain' }));
  link.download = 'scene.rs';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};
document.addEventListener('keydown', event => {
  if (!event.defaultPrevented && !editor.hasTextFocus() && event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    run.click();
  }
  if (event.key === 'Escape' && document.body.classList.contains('expanded')) $('#expand').click();
});

if (/Mac/.test(navigator.platform)) $('#run kbd').textContent = '⌘ ↵';
loadExample();
