import './site.js';
import './workspace.js?v=3';
import { enableSharing, readScene } from './share.js';

// Pages can't set the isolation headers rustc needs. Load the editor only
// after the worker controls the document. Hosts with headers skip this step.
if (!self.crossOriginIsolated && window === top && navigator.serviceWorker &&
    !navigator.serviceWorker.controller) {
  try {
    await navigator.serviceWorker.register('/isolation.worker.js');
    await navigator.serviceWorker.ready;
    location.reload();
    await new Promise(() => {}); // The next document starts the editor.
  } catch (error) {
    // Keep editing available even if the browser blocks service workers.
    console.warn('Cannot enable browser compilation', error);
  }
}
const { editor, openExample, setEditorTheme, showDiagnostics } = await import('./editor.js?v=3');

const $ = selector => document.querySelector(selector);
const example = $('#example');
const draftStatus = $('#draft-status');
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
const examples = new Map();
const recentBuilds = new Map();
let original = '';
let draftKey;
let lastSuccess;
let pendingPreview;
let autoCompile = false;
let compiling = false;
let timer;
let queued = false;
let sharedHash = '';
let loadedHash = '';
let loadId = 0;
let compiler;
let previewHTML;

// Keep drafts on this browser across deployments. Storage can be blocked or full.
function readLocal(key) {
  try { return localStorage.getItem('playground:' + key); } catch { return null; }
}

function writeLocal(key, value) {
  try {
    if (value === null) localStorage.removeItem('playground:' + key);
    else localStorage.setItem('playground:' + key, value);
    return true;
  } catch {
    return false;
  }
}

function showDraftStatus(code, saved) {
  const message = !saved ? 'Not saved' : code === original ? '' : 'Saved locally';
  if (draftStatus.textContent !== message) draftStatus.textContent = message;
}

// Keep rustc and the static libraries in memory across edits and scene switches.
function buildScene(code, stale) {
  if (!self.crossOriginIsolated || typeof SharedArrayBuffer === 'undefined') {
    throw new Error('The browser compiler requires a cross-origin isolated page. Use localhost or HTTPS with COOP and COEP headers.');
  }
  return new Promise((resolve, reject) => {
    function progress(message) {
      if (stale()) return;
      loading.textContent = message + '…';
      setStatus('busy', message);
    }
    if (!compiler) {
      progress('Loading Rust compiler');
      compiler = new Worker('/compiler.worker.js', { type: 'module' });
    }
    compiler.onerror = event => {
      compiler.terminate();
      compiler = null;
      reject(new Error(event.message || 'Failed to start the compiler worker.'));
    };
    compiler.onmessage = ({ data }) => {
      if (data.status) return progress(data.status);
      compiler.onmessage = compiler.onerror = null;
      if (data.error) reject(new Error(data.error));
      else resolve(data.result);
    };
    compiler.postMessage(code);
  });
}

// Keep one build running and queue only the latest edit after typing pauses.
editor.onDidChangeModelContent(event => {
  // Save even a blank file, a failed build, or an edit made before Run.
  if (draftKey) {
    const code = editor.getValue();
    showDraftStatus(code, writeLocal(draftKey, code === original ? null : code));
  }
  if (!autoCompile) return;
  clearTimeout(timer);
  queued = false;
  discardPreview();
  $('#reload').disabled = true;
  setStatus('busy', 'Edited');
  const cachedUndo = (event.isUndoing || event.isRedoing) && recentBuilds.has(editor.getValue());
  timer = setTimeout(compile, cachedUndo ? 0 : 300);
});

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
  for (const frame of output.children) frame.contentWindow?.postMessage({ showStats }, '*');
};

function discardPreview() {
  clearTimeout(pendingPreview?.timeout);
  pendingPreview?.frame.remove();
  pendingPreview = undefined;
}

// Keep the previous canvas visible until the new one has rendered its first frame.
function preview(build) {
  const frame = document.createElement('iframe');
  const timeout = setTimeout(() => {
    discardPreview();
    fail('Preview timed out', 'The preview did not draw a frame. Press Run to retry.');
  }, 30000);
  pendingPreview = { frame, build, timeout };
  setStatus('busy', 'Starting');
  frame.style.cssText = 'position:absolute;inset:0;opacity:0;pointer-events:none';
  frame.title = ((docExample || example)?.selectedOptions[0].text ?? $('.workspace').dataset.title) + ' preview';
  frame.sandbox = 'allow-scripts';
  frame.srcdoc = previewHTML;
  loading.hidden = Boolean(output.firstChild);
  output.append(frame);
  loading.classList.remove('failed');
  loading.textContent = 'Starting preview…';
  $('#reload').disabled = true;
}

window.addEventListener('message', event => {
  const frame = pendingPreview?.frame ?? output.firstChild;
  if (!frame || event.source !== frame.contentWindow || compiling || timer) return;
  if (event.data?.ready && pendingPreview) {
    frame.contentWindow.postMessage(pendingPreview.build.result.code, '*');
    if (showStats) frame.contentWindow.postMessage({ showStats }, '*');
  } else if (event.data?.error) {
    discardPreview();
    fail('Render failed', String(event.data.error));
    $('#reload').disabled = lastSuccess?.source !== editor.getValue();
  } else if (event.data?.running && pendingPreview) {
    clearTimeout(pendingPreview.timeout);
    lastSuccess = pendingPreview.build;
    // Reuse exact matches for undo, reset and switching examples. Only keep
    // successfully rendered builds in this tab, never live WebGL contexts.
    const { source, result } = lastSuccess;
    if (result.code.wasm.buffer.byteLength <= 4 * 1024 * 1024 && source.length <= 65536) {
      recentBuilds.delete(source);
      recentBuilds.set(source, result);
      if (recentBuilds.size > 4) recentBuilds.delete(recentBuilds.keys().next().value);
    }
    pendingPreview = undefined;
    if (output.firstChild !== frame) output.firstChild.remove();
    frame.removeAttribute('style');
    loading.hidden = true;
    $('#reload').disabled = false;
    setStatus('success', lastSuccess.duration);
  }
});

async function compile() {
  if (!editor.getModel()) return;
  clearTimeout(timer);
  timer = null;
  if (compiling) {
    queued = true;
    return;
  }
  discardPreview();
  const model = editor.getModel();
  const version = model.getVersionId();
  compiling = true;
  const id = loadId;
  const stale = () => id !== loadId || model !== editor.getModel() || model.getVersionId() !== version;
  const start = performance.now();
  run.disabled = $('#reload').disabled = true;
  loading.hidden = Boolean(output.firstChild);
  loading.classList.remove('failed', 'ready');
  loading.textContent = 'Compiling…';
  log.textContent = 'Compiling the Vello GPU scene to WebAssembly…';
  showConsole(false);
  setStatus('busy', 'Compiling');
  try {
    const code = model.getValue();
    const cached = lastSuccess?.source === code ? lastSuccess.result : recentBuilds.get(code);
    if (!previewHTML) {
      const response = await fetch('/preview.html');
      if (!response.ok) throw new Error('Could not load the preview.');
      previewHTML = await response.text();
      if (stale()) return;
    }
    const result = cached ?? await buildScene(code, stale);
    if (stale()) return;
    showDiagnostics(model, version, result.stderr);
    const details = result.stderr.trim();
    const versionInfo = 'Browser rustc · Vello GPU · main @ ' + result.revision + '\n';
    if (!result.success) {
      fail('Build failed', versionInfo + (details || 'The browser compiler exited without a diagnostic.'));
      return;
    }
    log.textContent = versionInfo + details;
    const duration = cached ? 'Reused build' : 'Compiled in ' + ((performance.now() - start) / 1000).toFixed(2) + 's';
    preview({ source: code, result, duration });
  } catch (error) {
    if (!stale()) fail('Compiler unavailable', error.message);
  } finally {
    compiling = false;
    if (id === loadId) run.disabled = false;
    if (queued) {
      queued = false;
      compile();
    }
  }
}

async function loadExample() {
  const id = ++loadId;
  draftKey = undefined;
  if (draftStatus) draftStatus.textContent = '';
  autoCompile = false;
  discardPreview();
  clearTimeout(timer);
  timer = null;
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
    let source = examples.get(name);
    if (name === 'shared') {
      source = await readScene(sharedHash);
    } else if (source === undefined) {
      const response = await fetch('/examples/' + name + '.rs');
      if (!response.ok) throw new Error('Could not open the example.');
      source = await response.text();
      examples.set(name, source);
    }
    if (id !== loadId) return;
    original = source.replaceAll('\r\n', '\n');
    // Shared URLs get their own drafts and still require an explicit Run.
    const key = example ? 'draft:' + (name === 'shared' ? sharedHash : name) : null;
    const initial = (key && readLocal(key)) ?? original;
    openExample(name, initial, name === 'shared' && loadedHash !== sharedHash);
    draftKey = key;
    if (draftKey) {
      // An existing Monaco model can contain newer edits than local storage.
      const code = editor.getValue();
      showDraftStatus(code, code === initial);
    }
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
    autoCompile = true;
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
  const saved = readLocal('example');
  let selected = [...example.options].find(option => option.value === saved)?.value ?? 'orbit';
  const fromLink = () => {
    if (location.hash.startsWith('#code=')) {
      sharedHash = location.hash;
      if (!example.querySelector('[value="shared"]')) example.add(new Option('Shared', 'shared'));
      example.value = 'shared';
    } else {
      example.value = selected;
    }
  };
  fromLink();
  window.addEventListener('hashchange', () => {
    if (example.value !== 'shared' && !location.hash.startsWith('#code=')) return;
    fromLink();
    loadExample();
  });
  example.addEventListener('change', () => {
    if (example.value !== 'shared') {
      selected = example.value;
      writeLocal('example', selected);
    }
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
  autoCompile = true;
  compile();
  if (matchMedia('(max-width: 850px)').matches) $('.preview').scrollIntoView({ block: 'start' });
};
$('#reload').onclick = () => {
  showConsole(false);
  preview(lastSuccess);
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
