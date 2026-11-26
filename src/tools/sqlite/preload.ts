// "Everything offline": the worker and sql.js's WebAssembly load only when a database opens, so
// they're started once here with an empty one and stopped again, which leaves their files with the
// service worker.

export default () =>
  new Promise<void>((resolve) => {
    const worker = new Worker(new URL('./sqlite.worker.ts', import.meta.url), { type: 'module' });
    const done = () => {
      worker.terminate();
      resolve();
    };
    worker.onmessage = done;
    worker.onerror = done;
    worker.postMessage({ id: 0, op: 'open', bytes: null });
    setTimeout(done, 10_000);
  });
