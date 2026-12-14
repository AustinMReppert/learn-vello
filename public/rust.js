import { languages, Range } from './vendor/monaco.js';

const status = document.querySelector('.language');
let worker;
let ready;
let nextId = 0;
const pending = new Map();

function showStatus(label, title) {
  status.lastChild.textContent = label;
  status.title = title;
}

function stop(error) {
  worker?.terminate();
  worker = ready = undefined;
  for (const finish of pending.values()) finish();
  pending.clear();
  status.setAttribute('aria-pressed', 'false');
  if (error) {
    console.error('rust-analyzer', error);
    showStatus('Retry IntelliSense', error);
  } else {
    showStatus('Analysis off', 'Resume local rust-analyzer');
  }
}

function start() {
  status.setAttribute('aria-pressed', 'true');
  showStatus('Indexing Rust…', 'Loading rust-analyzer and Vello in the browser');
  worker = new Worker('/analyzer.worker.js', { type: 'module' });
  ready = new Promise(resolve => pending.set(0, resolve));
  worker.onerror = event => stop(event.message || 'Could not start rust-analyzer.');
  worker.onmessage = ({ data }) => {
    if (data.error) return stop(data.error);
    if (data.revision) {
      showStatus('rust-analyzer', 'Running in this browser. Click to pause. Vello ' + data.revision.slice(0, 8));
      pending.get(0)(true);
      pending.delete(0);
      return;
    }
    pending.get(data.id)?.(data.result);
    pending.delete(data.id);
  };
}

// The worker owns one incremental Rust database. Only source snapshots and
// editor positions cross the worker boundary, including for unsaved code.
async function query(feature, model, position, token, snapshot) {
  if (!worker || token?.isCancellationRequested) return;
  const session = worker;
  const version = model.getVersionId();
  const { code = model.getValue(), completion } = snapshot ?? {};
  const current = () => worker === session && !token?.isCancellationRequested && !model.isDisposed();
  if (!await ready || !current()) return;
  const id = ++nextId;
  const result = await new Promise(resolve => {
    const cancel = token?.onCancellationRequested(() => {
      pending.delete(id);
      resolve();
    });
    pending.set(id, value => { cancel?.dispose(); resolve(value); });
    worker.postMessage({ id, request: {
      feature, code, completion, line: position.lineNumber - 1, character: position.column - 1,
    } });
  });
  // Monaco tracks edits as the user filters or accepts a completion.
  if (current() && (snapshot || model.getVersionId() === version)) return result;
}

// LSP and Monaco both use UTF-16 columns. LSP positions are zero-based.
function range({ start, end }) {
  return new Range(start.line + 1, start.character + 1, end.line + 1, end.character + 1);
}

function markdown(content) {
  if (!content) return;
  const value = typeof content === 'string' ? content : content.value;
  // Rustdoc can include user comments. Do not load embedded images or enable commands.
  return { value: value.replace(/!\[/g, '\\!['), isTrusted: false, supportHtml: false };
}

const hover = {
  async provideHover(model, position, token) {
    const result = await query('hover', model, position, token);
    if (!result?.contents) return;
    return { contents: [markdown(result.contents)], range: result.range && range(result.range) };
  },
};

const signatureHelp = {
  signatureHelpTriggerCharacters: ['(', ','],
  signatureHelpRetriggerCharacters: [')'],
  async provideSignatureHelp(model, position, token) {
    const result = await query('signatureHelp', model, position, token);
    if (!result?.signatures.length) return;
    for (const signature of result.signatures) {
      signature.documentation = markdown(signature.documentation);
      for (const param of signature.parameters ?? []) param.documentation = markdown(param.documentation);
    }
    return { value: result, dispose() {} };
  },
};

const definition = {
  async provideDefinition(model, position, token) {
    const result = await query('definition', model, position, token);
    if (result) return { uri: model.uri, range: range(result) };
  },
};

// LSP CompletionItemKind uses different numeric values from Monaco.
const kinds = ('_ Text Method Function Constructor Field Variable Class Interface Module Property Unit ' +
  'Value Enum Keyword Snippet Color File Reference Folder EnumMember Constant Struct Event Operator TypeParameter')
  .split(' ').map(name => languages.CompletionItemKind[name]);

function edits(item) {
  return item.additionalTextEdits.map(edit => ({ range: range(edit.range), text: edit.newText }));
}

const completions = {
  triggerCharacters: ['.', ':'],
  async provideCompletionItems(model, position, context, token) {
    if (context.triggerCharacter === ':' &&
        !model.getLineContent(position.lineNumber).slice(0, position.column - 1).endsWith('::')) return;
    const code = model.getValue();
    const word = model.getWordUntilPosition(position);
    const fallback = new Range(position.lineNumber, word.startColumn, position.lineNumber, position.column);
    const result = await query('completion', model, position, token, { code });
    if (!result) return;
    const suggestions = result.items.map(item => {
      const insertText = item.textEdit?.newText ?? item.insertText ?? item.label;
      return {
        label: { label: item.label, ...item.labelDetails },
        kind: kinds[item.kind] ?? languages.CompletionItemKind.Text,
        sortText: item.sortText, filterText: item.filterText,
        range: item.textEdit ? range(item.textEdit.range) : fallback,
        insertText, insertTextRules: item.insertTextFormat === 2 ? languages.CompletionItemInsertTextRule.InsertAsSnippet : 0,
        command: insertText.includes('($0)') ? { id: 'editor.action.triggerParameterHints', title: 'Show parameters' } : undefined,
        detail: item.detail ?? item.labelDetails?.description,
        documentation: markdown(item.documentation),
        // Even an empty array tells Monaco all edits are ready to apply.
        additionalTextEdits: item.data ? undefined : edits(item),
        resolve: item.data && { model, position, code, completion: item.data, extra: edits(item) },
      };
    });
    return { suggestions, incomplete: result.isIncomplete };
  },
  async resolveCompletionItem(item, token) {
    if (!item.resolve || token?.isCancellationRequested) return item;
    const { model, position, extra } = item.resolve;
    if (model.isDisposed()) return item;
    // The widget cancels its token when it closes, even when the accept
    // command is still waiting for the same import. Use the original source.
    item.resolve.pending ??= query('resolve', model, position, undefined, item.resolve);
    const result = await item.resolve.pending;
    if (result && model.isAttachedToEditor()) item.additionalTextEdits = [...extra, ...edits(result)];
    return item;
  },
};

export function installAnalyzer() {
  languages.registerHoverProvider('rust', hover);
  languages.registerCompletionItemProvider('rust', completions);
  languages.registerSignatureHelpProvider('rust', signatureHelp);
  languages.registerDefinitionProvider('rust', definition);
  status.onclick = () => worker ? stop() : start();
  start();
}
