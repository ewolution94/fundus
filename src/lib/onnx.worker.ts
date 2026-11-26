// ONNX Runtime Web in a worker, so a model's second or two of work never freezes the page. WebAssembly
// on up to four threads where the page is cross-origin isolated (server/server.mjs sends COOP and
// COEP), one otherwise. The runtime's glue and WebAssembly come from /models/ (shared/models.mjs),
// which the service worker answers from the cache once the user has downloaded them; the model's
// bytes come from the page. Nothing leaves.

import * as ort from 'onnxruntime-web/wasm';

const RUNTIME = {
  mjs: '/models/ort-1.31.1/ort-wasm-simd-threaded.mjs',
  wasm: '/models/ort-1.31.1/ort-wasm-simd-threaded.wasm',
};

ort.env.wasm.wasmPaths = RUNTIME;
ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1)) : 1;
ort.env.logLevel = 'error';

const sessions = new Map<string, ort.InferenceSession>();

type Feed = { type: 'float32'; data: Float32Array; dims: number[] };
type Message =
  | { id: number; kind: 'open'; key: string; model: ArrayBuffer }
  | { id: number; kind: 'run'; key: string; feeds: Record<string, Feed> }
  | { id: number; kind: 'close'; key: string };

self.onmessage = async (event: MessageEvent<Message>) => {
  const m = event.data;
  try {
    if (m.kind === 'open') {
      if (!sessions.has(m.key)) sessions.set(m.key, await ort.InferenceSession.create(new Uint8Array(m.model), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }));
      const s = sessions.get(m.key)!;
      self.postMessage({ id: m.id, ok: { inputs: s.inputNames, outputs: s.outputNames, threads: ort.env.wasm.numThreads } });
    } else if (m.kind === 'run') {
      const s = sessions.get(m.key);
      if (!s) throw new Error(`No session ${m.key}`);
      const feeds: Record<string, ort.Tensor> = {};
      for (const [name, f] of Object.entries(m.feeds)) feeds[name] = new ort.Tensor(f.type, f.data, f.dims);
      const results = await s.run(feeds);
      const out: Record<string, { data: Float32Array; dims: number[] }> = {};
      const transfer: ArrayBuffer[] = [];
      for (const [name, tensor] of Object.entries(results)) {
        const data = tensor.data as Float32Array;
        out[name] = { data, dims: [...tensor.dims] };
        transfer.push(data.buffer as ArrayBuffer);
      }
      self.postMessage({ id: m.id, ok: out }, { transfer });
    } else if (m.kind === 'close') {
      await sessions.get(m.key)?.release();
      sessions.delete(m.key);
      self.postMessage({ id: m.id, ok: true });
    }
  } catch (error) {
    self.postMessage({ id: m.id, error: String((error as Error)?.message ?? error) });
  }
};
