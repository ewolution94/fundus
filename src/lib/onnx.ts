// A model from shared/models.mjs, run by ONNX Runtime in a worker (onnx.worker.ts). The tool shows
// <Download tool=…> first, so the files are on the device before `open` is called.
//
//   const model = await openModel('/models/realesrgan-x4v3-83adcbbe.onnx');
//   const out = await model.run({ [model.inputs[0]]: { type: 'float32', data, dims: [1, 3, 128, 128] } });
//
// Feeds' buffers are transferred to the worker (the arrays are empty afterwards); outputs come back
// transferred too.

import { bytesOf } from './models.ts';

export interface Feed {
  type: 'float32';
  data: Float32Array;
  dims: number[];
}
export interface Output {
  data: Float32Array;
  dims: number[];
}
export interface Model {
  inputs: string[];
  outputs: string[];
  /** The threads ONNX Runtime runs on (1 where the page isn't cross-origin isolated). */
  threads: number;
  run(feeds: Record<string, Feed>): Promise<Record<string, Output>>;
  close(): Promise<void>;
}

let worker: Worker | null = null;
let next = 0;
const waiting = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>();

function call<T>(message: Record<string, unknown>, transfer: Transferable[] = []): Promise<T> {
  if (!worker) {
    worker = new Worker(new URL('./onnx.worker.ts', import.meta.url), { type: 'module', name: 'fundus-onnx' });
    worker.onmessage = (event) => {
      const { id, ok, error } = event.data;
      const w = waiting.get(id);
      waiting.delete(id);
      if (error) w?.reject(new Error(error));
      else w?.resolve(ok);
    };
    worker.onerror = (event) => {
      for (const w of waiting.values()) w.reject(new Error(event.message || 'The model stopped'));
      waiting.clear();
      worker = null;
    };
  }
  const id = ++next;
  return new Promise<T>((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    worker!.postMessage({ id, ...message }, transfer);
  });
}

/** Opens a model (once per page; later calls reuse its session). */
export async function openModel(path: string): Promise<Model> {
  const model = await bytesOf(path);
  const info = await call<{ inputs: string[]; outputs: string[]; threads: number }>({ kind: 'open', key: path, model }, [model]);
  return {
    ...info,
    run: (feeds) =>
      call<Record<string, Output>>(
        { kind: 'run', key: path, feeds },
        Object.values(feeds).map((f) => f.data.buffer as ArrayBuffer),
      ),
    close: () => call<void>({ kind: 'close', key: path }),
  };
}

/** Planar RGB in 0–1 (NCHW, what both models take) from RGBA pixels. */
export function planar(rgba: Uint8ClampedArray, width: number, height: number): Float32Array {
  const n = width * height;
  const out = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) {
    out[i] = rgba[i * 4] / 255;
    out[i + n] = rgba[i * 4 + 1] / 255;
    out[i + 2 * n] = rgba[i * 4 + 2] / 255;
  }
  return out;
}
