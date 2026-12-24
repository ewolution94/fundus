// Asks the worker (analyse.worker.ts), one started for each question and stopped with its answer.

import type { Grid as Found } from './tempo.ts';
import type { Spectrum } from './spectrum.ts';
import { RATE } from '../audio/audio.ts';
import { channelsOf } from '../audio/media.ts';

function mix(buffer: AudioBuffer): Float32Array {
  const channels = channelsOf(buffer);
  const out = channels[0].slice();
  if (channels.length > 1) {
    for (let c = 1; c < channels.length; c++) for (let i = 0; i < out.length; i++) out[i] += channels[c][i];
    for (let i = 0; i < out.length; i++) out[i] /= channels.length;
  }
  return out;
}

function ask<T>(buffer: AudioBuffer, want: 'grid' | 'spectrum'): Promise<T> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./analyse.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      worker.terminate();
      resolve(e.data as T);
    };
    worker.onerror = (e) => {
      e.preventDefault();
      worker.terminate();
      reject(new Error(e.message || 'The song couldn’t be read'));
    };
    const mono = mix(buffer);
    worker.postMessage({ mono, rate: RATE, want }, [mono.buffer as ArrayBuffer]);
  });
}

export const findGrid = (buffer: AudioBuffer) => ask<Found>(buffer, 'grid');
export const readSpectrum = (buffer: AudioBuffer) => ask<Spectrum>(buffer, 'spectrum');
