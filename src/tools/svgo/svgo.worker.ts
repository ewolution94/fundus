// SVGO away from the page: a big drawing (a map, a traced photo) takes a while, and the page stays
// free meanwhile. One job a message; the answer carries the job's id.

import { run, type Options, type Result } from './svgo.ts';

export interface Job {
  id: number;
  svg: string;
  options: Options;
}

export interface Answer {
  id: number;
  result: Result;
}

const scope = globalThis as unknown as { postMessage(message: Answer): void; onmessage: ((e: MessageEvent<Job>) => void) | null };

scope.onmessage = (e) => {
  const { id, svg, options } = e.data;
  scope.postMessage({ id, result: run(svg, options) });
};
