import { editor as editorApi, languages, MarkerSeverity, Range } from './vendor/monaco.js';

const allowed = new WeakSet();
let ready;
let revision;
let timer;
const status = document.querySelector('.language');
let enabled = true;
let retry;
let generation = 0;

function showStatus(label, title) {
  status.lastChild.textContent = label;
  status.title = title;
}

async function post(body, token) {
  if (!enabled || token?.isCancellationRequested) return;
  const controller = new AbortController();
  const cancel = token?.onCancellationRequested(() => controller.abort());
  try {
    const response = await fetch('/analysis', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body), signal: controller.signal,
    });
    if (!response.ok) throw new Error(await response.text());
    return await response.json();
  } catch (error) {
    if (enabled && error.name !== 'AbortError' && !retry) {
      showStatus('Reconnecting…', 'Rust analysis unavailable. Retrying in a few seconds.');
      ready = undefined;
      retry = setTimeout(() => {
        retry = undefined;
        if (enabled) prepare();
      }, 5000);
    }
  } finally {
    cancel?.dispose();
  }
}

// A shared link is never sent to the language server until Run is pressed.
async function query(feature, model, position, token, completion) {
  if (!enabled || !allowed.has(model) || !ready) return;
  const version = model.getVersionId();
  const session = generation;
  const current = () => enabled && session === generation && !token?.isCancellationRequested && !model.isDisposed();
  const code = model.getValue();
  if (!await ready || !current()) return;
  const result = await post({
    feature, code, completion,
    line: position && position.lineNumber - 1, character: position && position.column - 1,
  }, token);
  // Monaco filters a pending completion list as more letters are typed. Its
  // cancellation token tells us when that suggestion session has actually ended.
  if (current() && (feature === 'completion' || model.getVersionId() === version)) return result;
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

function details(item) {
  return {
    detail: item.detail ?? item.labelDetails?.description,
    documentation: markdown(item.documentation),
    additionalTextEdits: item.additionalTextEdits?.map(edit => ({ range: range(edit.range), text: edit.newText })),
  };
}

const completions = {
  triggerCharacters: ['.', ':'],
  async provideCompletionItems(model, position, context, token) {
    if (context.triggerCharacter === ':' &&
        !model.getLineContent(position.lineNumber).slice(0, position.column - 1).endsWith('::')) return;
    const version = model.getVersionId();
    const word = model.getWordUntilPosition(position);
    const fallback = new Range(position.lineNumber, word.startColumn, position.lineNumber, position.column);
    const result = await query('completion', model, position, token);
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
        resolve: item.data && { model, position, version, key: item.data },
        ...details(item),
      };
    });
    return { suggestions, incomplete: result.isIncomplete };
  },
  async resolveCompletionItem(item, token) {
    if (!item.resolve) return item;
    const { model, position, version, key } = item.resolve;
    if (model.isDisposed() || model.getVersionId() !== version) return item;
    const result = await query('resolve', model, position, token, key);
    if (result) Object.assign(item, details(result));
    return item;
  },
};

const severity = [null, MarkerSeverity.Error, MarkerSeverity.Warning, MarkerSeverity.Info, MarkerSeverity.Hint];
function check(model) {
  clearTimeout(timer);
  if (!model || !allowed.has(model)) return;
  editorApi.setModelMarkers(model, 'rust-analyzer', []);
  if (!enabled) return;
  timer = setTimeout(async () => {
    const result = await query('diagnostic', model);
    if (!result) return;
    const markers = result.items.map(item => ({
      ...range(item.range), source: 'rust-analyzer', message: item.message,
      severity: severity[item.severity] ?? MarkerSeverity.Info,
    }));
    editorApi.setModelMarkers(model, 'rust-analyzer', markers);
  }, 350);
}

function prepare() {
  const session = ++generation;
  showStatus('Indexing Rust…', 'Loading rust-analyzer and Vello dependencies');
  ready = post({ feature: 'prepare' }).then(result => {
    if (!enabled || session !== generation) return false;
    if (result?.ready) {
      showStatus('rust-analyzer', 'Edits are sent to the Rust analyzer while you type. Click to pause. Vello ' + revision.slice(0, 8));
    }
    return result?.ready;
  });
}

export function installAnalyzer(editor) {
  languages.registerHoverProvider('rust', hover);
  languages.registerCompletionItemProvider('rust', completions);
  languages.registerSignatureHelpProvider('rust', signatureHelp);
  languages.registerDefinitionProvider('rust', definition);
  editor.onDidChangeModelContent(() => check(editor.getModel()));
  editor.onDidChangeModel(() => check(editor.getModel()));

  status.onclick = () => {
    enabled = !enabled;
    status.setAttribute('aria-pressed', String(enabled));
    clearTimeout(retry);
    retry = undefined;
    generation++;
    if (!enabled) {
      ready = undefined;
      showStatus('Analysis off', 'Click to send edits to rust-analyzer for IntelliSense');
    } else if (revision) {
      prepare();
    } else {
      showStatus('Rust 2024', 'Press Run to start Rust analysis');
    }
    check(editor.getModel());
  };

  return (model, nextRevision) => {
    allowed.add(model);
    const changed = revision !== nextRevision;
    revision = nextRevision;
    if (enabled && (changed || !ready && !retry)) prepare();
    check(model);
  };
}
