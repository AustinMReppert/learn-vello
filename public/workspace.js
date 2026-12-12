// The playground and docs share one set of editor and preview controls.
document.body.insertAdjacentHTML('afterbegin', `
  <svg xmlns="http://www.w3.org/2000/svg" class="symbols" aria-hidden="true">
    <symbol id="reset-icon" viewBox="0 0 24 24"><path d="M3 4v6h6M3.6 10a8.5 8.5 0 1 1 2.2 8"/></symbol>
    <symbol id="chevron" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></symbol>
    <symbol id="check" viewBox="0 0 24 24"><path d="m4 12 5 5L20 6"/></symbol>
  </svg>`);

document.querySelector('.toolbar').insertAdjacentHTML('beforeend', `
  <button id="reset" title="Restore the original example" aria-label="Reset example">
    <svg><use href="#reset-icon"/></svg><span>Reset</span>
  </button>
  <button id="download" title="Download scene.rs" aria-label="Download scene.rs">
    <svg viewBox="0 0 24 24"><path d="M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4"/></svg><span>Download</span>
  </button>
  ${document.querySelector('#example') ? `
  <button id="share" title="Share scene" aria-label="Share scene" aria-haspopup="dialog" disabled>
    <svg viewBox="0 0 24 24"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.8 1.8M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.8-1.8"/></svg><span>Share</span>
  </button>` : ''}
  <button id="run" disabled title="Run (Ctrl+Enter)" aria-keyshortcuts="Control+Enter Meta+Enter">
    <svg class="filled" viewBox="0 0 16 16"><path d="M3 2.4Q3 .8 4.5 1.6L14 7.2q1.2.8 0 1.6l-9.5 5.6Q3 15.2 3 13.6Z"/></svg>Run<kbd>Ctrl ↵</kbd>
  </button>`);

document.querySelector('.workspace').innerHTML = `
  <section class="panel editor" aria-label="Rust editor">
    <div class="panel-bar">
      <h2><svg viewBox="0 0 24 24" class="code-icon"><path d="m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16"/></svg>scene.rs</h2>
      <button class="icon" id="copy" title="Copy code" aria-label="Copy code">
        <svg viewBox="0 0 24 24"><rect x="8" y="8" width="13" height="13" rx="2.5"/><path d="M16 5V4a1 1 0 0 0-1-1H5a2 2 0 0 0-2 2v10a1 1 0 0 0 1 1h1"/></svg>
      </button>
    </div>
    <div id="source"></div>
    <div class="panel-foot">
      <button type="button" class="language" aria-label="Live Rust analysis" aria-pressed="true" title="Send edits to rust-analyzer as you type. Click to pause."><span class="rust-dot"></span>Rust 2024</button>
      <button id="suggest" title="Show code suggestions (Ctrl+Space)">Suggest <kbd>Ctrl+Space</kbd></button>
      <span id="position">Ln 1, Col 1</span>
    </div>
  </section>
  <section class="panel preview" aria-label="App preview">
    <div class="panel-bar">
      <h2><svg viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="14" rx="2.5"/><path d="M8 21h8m-4-3v3"/></svg>Preview <span class="backend">WebGL2</span></h2>
      <button class="icon" id="stats" title="Show performance data" aria-label="Performance data" aria-pressed="false">
        <svg viewBox="0 0 24 24"><path d="M2 12h5l3-9 4 18 3-9h5"/></svg><span>Stats</span>
      </button>
      <button class="icon" id="reload" title="Restart preview" aria-label="Restart preview" disabled>
        <svg viewBox="0 0 24 24"><path d="M21 4v6h-6M3 20v-6h6M20.4 10A8.8 8.8 0 0 0 4 8m-.4 6A8.8 8.8 0 0 0 20 16"/></svg>
      </button>
      <button class="icon" id="expand" title="Expand preview" aria-label="Expand preview" aria-pressed="false">
        <svg class="expand-icon" viewBox="0 0 24 24"><path d="M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5"/></svg>
        <svg class="shrink-icon" viewBox="0 0 24 24"><path d="M9 4v5H4m16 0h-5V4m0 16v-5h5M4 15h5v5"/></svg>
      </button>
    </div>
    <div class="stage">
      <div id="output"></div>
      <div id="loading" role="status">Compiling…</div>
    </div>
    <button class="panel-foot" id="console-toggle" aria-expanded="false" aria-controls="console">
      <svg viewBox="0 0 24 24"><path d="m4 5 7 7-7 7m9 0h7"/></svg>Console
      <span id="status" role="status">Compiling</span>
      <svg><use href="#chevron"/></svg>
    </button>
    <pre id="console" tabindex="0" hidden></pre>
  </section>`;
