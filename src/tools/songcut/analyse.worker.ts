// The song read off the main thread: its tempo and where the bars fall, and Song to video's bars.

import { computeBands } from './bands.ts';
import { detectGrid } from './tempo.ts';
import { spectrum } from './spectrum.ts';

self.onmessage = (event: MessageEvent<{ mono: Float32Array; rate: number; want: 'grid' | 'spectrum' }>) => {
  const { mono, rate, want } = event.data;
  const post = (self as unknown as Worker).postMessage.bind(self);
  if (want === 'grid') post(detectGrid(computeBands(mono, rate)));
  else {
    const made = spectrum(mono, rate);
    post(made, [made.data.buffer as ArrayBuffer]);
  }
};
