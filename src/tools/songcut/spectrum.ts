// Song to video's bars: how loud each stretch of pitch is, thirty times a second, worked out once for
// the whole song, so the preview and the saved video move alike. Low to high in equal musical steps,
// on a decibel scale; a bar jumps up with the sound and falls back slowly.

import { fft } from './fft.ts';

export const BARS = 32;
export const BARS_FPS = 30;
const SIZE = 2048;
const [LOW, HIGH] = [45, 14000];

export interface Spectrum {
  fps: number;
  /** BARS values (0–1) a frame, one frame after the other. */
  data: Float32Array;
}

export function spectrum(mono: Float32Array, rate: number): Spectrum {
  const hop = rate / BARS_FPS;
  const frames = Math.max(1, Math.ceil(mono.length / hop));
  const data = new Float32Array(frames * BARS);
  const window = Float64Array.from({ length: SIZE }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE));
  const re = new Float64Array(SIZE);
  const im = new Float64Array(SIZE);
  // Each bar's bins: at least one of its own, so the lowest bars don't show the same bin twice.
  const edges: number[] = [];
  for (let b = 0; b <= BARS; b++) {
    const bin = (LOW * (HIGH / LOW) ** (b / BARS) * SIZE) / rate;
    edges.push(Math.max(b ? edges[b - 1] + 1 : 1, Math.round(bin)));
  }
  let top = -Infinity;
  for (let f = 0; f < frames; f++) {
    const start = Math.round(f * hop) - SIZE / 2;
    for (let i = 0; i < SIZE; i++) {
      re[i] = (mono[start + i] ?? 0) * window[i];
      im[i] = 0;
    }
    fft(re, im);
    for (let b = 0; b < BARS; b++) {
      let power = 0;
      for (let k = edges[b]; k < edges[b + 1] && k < SIZE / 2; k++) power = Math.max(power, re[k] * re[k] + im[k] * im[k]);
      // Music gets quieter with pitch, about 3 dB an octave: lifted, so the high bars move too.
      const db = 10 * Math.log10(power + 1e-9) + (b / BARS) * 22;
      data[f * BARS + b] = db;
      if (db > top) top = db;
    }
  }
  // 48 dB under the loudest is a bar at rest; a bar falls back over about a third of a second.
  for (let b = 0; b < BARS; b++) {
    let level = 0;
    for (let f = 0; f < frames; f++) {
      const i = f * BARS + b;
      const now = top > -60 ? Math.min(1, Math.max(0, (data[i] - top + 48) / 46)) : 0;
      level = Math.max(now, level * 0.86);
      data[i] = level;
    }
  }
  return { fps: BARS_FPS, data };
}

/** The bars at `t` seconds. */
export function barsAt(s: Spectrum | null, t: number): Float32Array | null {
  if (!s) return null;
  const frames = s.data.length / BARS;
  const f = Math.min(frames - 1, Math.max(0, Math.round(t * s.fps)));
  return s.data.subarray(f * BARS, (f + 1) * BARS);
}
