import { copyFile } from 'node:fs/promises';
import { build } from 'esbuild';

// Bundle Monaco once. Changes to the playground's own JS need only a refresh.
const out = 'public/vendor';
const options = { bundle: true, minify: true, format: 'esm', target: 'es2022' };

// Use Monaco's feature entry points for the single Rust editor. The regular
// suggestion popup uses suggestController. The separate inline completion
// UI, diff editor and features without a Rust provider can stay out.
const editorFeatures = [
  'anchorSelect', 'bracketMatching', 'caretOperations', 'clipboard', 'codeEditor', 'codicon',
  'comment', 'contextmenu', 'cursorUndo', 'dnd', 'documentSymbols', 'dropOrPasteInto',
  'find', 'folding', 'fontZoom', 'format', 'gotoError', 'gotoLine', 'gotoSymbol', 'hover',
  'indentation', 'inlineProgress', 'inPlaceReplace', 'insertFinalNewLine', 'inspectTokens',
  'iPadShowKeyboard', 'lineSelection', 'linesOperations', 'links', 'longLinesHelper',
  'middleScroll', 'multicursor', 'parameterHints', 'quickCommand', 'quickHelp', 'quickOutline',
  'readOnlyMessage', 'referenceSearch', 'smartSelect', 'snippet', 'toggleHighContrast',
  'toggleTabFocusMode', 'tokenization', 'unicodeHighlighter', 'unusualLineTerminators',
  'wordHighlighter', 'wordOperations', 'wordPartOperations',
];
await build({
  ...options,
  stdin: {
    resolveDir: process.cwd(),
    contents: `
      export * from 'monaco-editor/editor';
      ${editorFeatures.map(name => `import 'monaco-editor/features/${name}/register';`).join('\n')}
      import 'monaco-editor/editor/contrib/suggest/browser/suggestController';
      import 'monaco-editor/languages/definitions/rust/register';
    `,
  },
  loader: { '.ttf': 'file' },
  outfile: out + '/monaco.js',
});
await build({
  ...options,
  entryPoints: ['monaco-editor/editor/editor.worker'],
  outfile: out + '/editor.worker.js',
});
for (const file of ['LICENSE', 'ThirdPartyNotices.txt']) {
  await copyFile('node_modules/monaco-editor/' + file, out + '/' + file);
}

// Static Rust snippets only need the highlighter and its Rust grammar.
await build({
  ...options,
  stdin: {
    resolveDir: process.cwd(),
    contents: `
      import 'prismjs/components/prism-core';
      import 'prismjs/components/prism-rust';
    `,
  },
  outfile: out + '/prism-rust.js',
});
await copyFile('node_modules/prismjs/LICENSE', out + '/prism-LICENSE.txt');

// The last helper thread can remain blocked at process exit. Replacements
// must start without another network request, even with the HTTP cache off.
const thread = await build({
  ...options,
  entryPoints: ['compiler/browser/thread.js'],
  write: false,
});
await build({
  ...options,
  entryPoints: ['@bjorn3/browser_wasi_shim'],
  footer: { js: 'export const threadSource = ' + JSON.stringify(thread.outputFiles[0].text) + ';' },
  outfile: out + '/wasi.js',
});
