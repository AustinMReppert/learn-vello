import { WASI } from '@bjorn3/browser_wasi_shim';

// One WebAssembly instance per WASI thread, with a shared Rust heap. The
// coordinator owns the file descriptor table, including files made by LLVM.
self.onmessage = ({ data: { module, memory, sync, id, arg } }) => {
  function call(name, ...args) {
    Atomics.store(sync, 0, 0);
    postMessage({ name, args });
    Atomics.wait(sync, 0, 0);
    return sync[1];
  }

  try {
    const wasi = new WASI([], [], [], { debug: false });
    const imports = wasi.wasiImport;
    for (const name of Object.keys(imports)) {
      if (!['clock_time_get', 'random_get', 'sched_yield', 'proc_exit'].includes(name)) {
        imports[name] = (...args) => call(name, ...args);
      }
    }
    const instance = new WebAssembly.Instance(module, {
      env: { memory },
      wasi_snapshot_preview1: imports,
      wasi: { 'thread-spawn': ptr => call('spawn', ptr) },
      // No child processes, filesystem on the host, or native plugins.
      wasix_32v1: { fd_pipe: () => 52, proc_spawn3: () => 52 },
    });
    if (id === 0) {
      postMessage({ exit: wasi.start(instance) });
    } else {
      wasi.initialize(instance);
      instance.exports.wasi_thread_start(id, arg);
      postMessage({ done: true });
    }
  } catch (error) {
    // rustc can call proc_exit from a child on diagnostics.
    if (Number.isInteger(error.code)) postMessage({ exit: error.code });
    else postMessage({ error: error.stack || String(error) });
  }
};
