// A sound's loop, made away from the page: rain takes the better part of a second on a phone, and the
// page keeps answering meanwhile. The two channels go back as transferred buffers, not copies.

import { makeLoop, type Kind } from './noise.ts';

export interface Job {
  id: number;
  kind: Kind;
  rate: number;
}

const scope = globalThis as unknown as { postMessage(message: unknown, transfer: Transferable[]): void; onmessage: ((e: MessageEvent<Job>) => void) | null };

scope.onmessage = (e) => {
  const { id, kind, rate } = e.data;
  const loop = makeLoop(kind, rate);
  scope.postMessage({ id, kind, rate, channels: loop.channels }, loop.channels.map((c) => c.buffer));
};
