import { copyFile } from 'node:fs/promises';
import { build } from 'esbuild';

// Bundle Monaco once. Changes to the playground's own JS need only a refresh.
const out = 'public/vendor';
const options = { bundle: true, minify: true, format: 'esm', target: 'es2022' };
await build({
  ...options,
  stdin: {
    resolveDir: process.cwd(),
    contents: `
      export * from 'monaco-editor/editor';
      import 'monaco-editor/features/register.all';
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
