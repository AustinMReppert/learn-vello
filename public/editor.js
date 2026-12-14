import * as monaco from './vendor/monaco.js';
import { installAnalyzer } from './rust.js?v=3';

self.MonacoEnvironment = {
  getWorker: () => new Worker(new URL('./vendor/editor.worker.js', import.meta.url), { type: 'module' })
};

const host = document.querySelector('#source');
const position = document.querySelector('#position');
const compact = matchMedia('(max-width: 600px)');
export const editor = monaco.editor.create(host, {
  model: null,
  ariaLabel: 'Rust source code',
  automaticLayout: true,
  fixedOverflowWidgets: true,
  hover: { enabled: true, delay: 250 },
  minimap: { enabled: false },
  stickyScroll: { enabled: false },
  scrollBeyondLastLine: false,
  fontFamily: getComputedStyle(host).getPropertyValue('--mono'),
  fontSize: compact.matches ? 12 : 14,
  lineHeight: compact.matches ? 20 : 23,
  lineNumbersMinChars: 3,
  padding: { top: 12, bottom: 16 },
  quickSuggestions: { other: true, strings: false, comments: false },
  wordBasedSuggestions: 'off',
  suggest: { insertMode: 'replace' },
  tabSize: 4,
  insertSpaces: true,
  detectIndentation: false,
});
installAnalyzer();

compact.addEventListener('change', () => {
  editor.updateOptions({ fontSize: compact.matches ? 12 : 14, lineHeight: compact.matches ? 20 : 23 });
});

export function setEditorTheme(dark) {
  monaco.editor.setTheme(dark ? 'vs-dark' : 'vs');
}

// A model per example keeps edits, undo history and scroll position independent.
const views = new WeakMap();
editor.onWillChangeModel(() => {
  if (editor.getModel()) views.set(editor.getModel(), editor.saveViewState());
});

export function openExample(name, source, replace = false) {
  const uri = monaco.Uri.file('/' + name + '/scene.rs');
  if (replace) monaco.editor.getModel(uri)?.dispose();
  const model = monaco.editor.getModel(uri) ?? monaco.editor.createModel(source, 'rust', uri);
  editor.setModel(model);
  if (views.has(model)) editor.restoreViewState(views.get(model));
  editor.updateOptions({ readOnly: false });
  updatePosition();
}

function updatePosition() {
  const { lineNumber, column } = editor.getPosition();
  position.textContent = 'Ln ' + lineNumber + ', Col ' + column;
}

editor.onDidChangeCursorPosition(updatePosition);
editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => document.querySelector('#run').click());
document.querySelector('#suggest').onclick = () => {
  editor.focus();
  editor.trigger('toolbar', 'editor.action.triggerSuggest', {});
};

editor.onDidChangeModelContent(() => monaco.editor.setModelMarkers(editor.getModel(), 'rustc', []));

// Show compiler locations in scene.rs. Keep the full diagnostic in the console.
export function showDiagnostics(model, version, stderr) {
  if (model.getVersionId() !== version) return;
  const markers = [];
  const location = /^(error|warning)(?:\[\w+\])?: (.+)\r?\n\s*-->\s+src[/\\]scene\.rs:(\d+):(\d+)/gm;
  for (const [, level, message, row, col] of stderr.matchAll(location)) {
    const lineNumber = Number(row);
    const column = Number(col);
    const word = model.getWordAtPosition({ lineNumber, column });
    markers.push({
      severity: level === 'error' ? monaco.MarkerSeverity.Error : monaco.MarkerSeverity.Warning,
      message, source: 'rustc',
      startLineNumber: lineNumber, endLineNumber: lineNumber,
      startColumn: column, endColumn: word?.endColumn ?? column + 1,
    });
  }
  monaco.editor.setModelMarkers(model, 'rustc', markers);
}
