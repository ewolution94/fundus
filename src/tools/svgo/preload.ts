// "Everything offline": the worker (SVGO inside it) loads only when a drawing comes in, so it's
// started once here with a tiny one and stopped again, which leaves its file with the service worker.

import { DEFAULTS } from './svgo.ts';

export default () =>
  new Promise<void>((resolve) => {
    const worker = new Worker(new URL('./svgo.worker.ts', import.meta.url), { type: 'module' });
    const done = () => {
      worker.terminate();
      resolve();
    };
    worker.onmessage = done;
    worker.onerror = done;
    worker.postMessage({ id: 0, svg: '<svg xmlns="http://www.w3.org/2000/svg"/>', options: DEFAULTS });
    setTimeout(done, 5000);
  });
