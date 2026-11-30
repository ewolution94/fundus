// F-306 Noise: the sounds without the browser. Seeded generators for white noise, pink noise (Paul
// Kellet's refined filter), brown noise (leaky integration) and rain (a pink bed, high-passed, under
// drops that ring and rise like bubbles); a long loop whose seam is an equal-power crossfade of its
// tail onto its head, so it repeats without a click; every sound brought to the same loudness. And the
// spectrum: Welch's method on a radix-2 FFT, the slope in dB an octave, third-octave bands for the
// picture. Plain TypeScript with erasable types and no DOM, so the tests measure the very same code.

import { Meter } from '../loudness/loudness.ts';

export type Kind = 'white' | 'pink' | 'brown' | 'rain';
export const KINDS: Kind[] = ['white', 'pink', 'brown', 'rain'];

// ── Generators ──────────────────────────────────────────────────────────────────────────

/** Uniform numbers in −1…1 from a seed (xorshift32): the same seed, the same noise. */
export function uniform(seed: number): () => number {
  let s = seed >>> 0 || 0x2545f491;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 0x80000000 - 1;
  };
}

/** One channel of a sound, a sample at a time. */
export interface Source {
  next(): number;
}

/** Every frequency equally strong: a flat spectrum, a hiss. */
export class White implements Source {
  private random: () => number;
  constructor(seed: number) {
    this.random = uniform(seed);
  }
  next() {
    return this.random();
  }
}

/**
 * Paul Kellet's refined pink filter: seven first-order sections that together fall 3 dB an octave
 * (within a twentieth of a dB above 10 Hz at 44.1 kHz, close enough at 48 kHz). Each octave carries the
 * same energy: softer than white, like a waterfall.
 */
export class Pink implements Source {
  private random: () => number;
  private b0 = 0;
  private b1 = 0;
  private b2 = 0;
  private b3 = 0;
  private b4 = 0;
  private b5 = 0;
  private b6 = 0;
  constructor(seed: number) {
    this.random = uniform(seed);
  }
  next() {
    const w = this.random();
    this.b0 = 0.99886 * this.b0 + w * 0.0555179;
    this.b1 = 0.99332 * this.b1 + w * 0.0750759;
    this.b2 = 0.969 * this.b2 + w * 0.153852;
    this.b3 = 0.8665 * this.b3 + w * 0.3104856;
    this.b4 = 0.55 * this.b4 + w * 0.5329522;
    this.b5 = -0.7616 * this.b5 - w * 0.016898;
    const out = this.b0 + this.b1 + this.b2 + this.b3 + this.b4 + this.b5 + this.b6 + w * 0.5362;
    this.b6 = w * 0.115926;
    return out * 0.11;
  }
}

/** Where brown noise stops falling: below this it's flat, so it can't wander off (a leaky integrator). */
export const BROWN_CORNER = 30;

/** White noise integrated, with a leak: 6 dB an octave down from 30 Hz, a rumble like surf. */
export class Brown implements Source {
  private random: () => number;
  private y = 0;
  private readonly a: number;
  constructor(seed: number, rate: number) {
    this.random = uniform(seed);
    this.a = Math.exp((-2 * Math.PI * BROWN_CORNER) / rate);
  }
  next() {
    this.y = this.a * this.y + (1 - this.a) * this.random();
    return this.y * 20;
  }
}

/** For the rain's bed: two one-pole high-passes (12 dB an octave) and a one-pole low-pass. */
class Band {
  private x1 = 0;
  private h1 = 0;
  private y1 = 0;
  private h2 = 0;
  private lp = 0;
  private readonly h: number;
  private readonly l: number;
  constructor(rate: number, high: number, low: number) {
    this.h = Math.exp((-2 * Math.PI * high) / rate);
    this.l = 1 - Math.exp((-2 * Math.PI * low) / rate);
  }
  next(x: number) {
    const a = this.h * (this.h1 + x - this.x1);
    this.x1 = x;
    this.h1 = a;
    const b = this.h * (this.h2 + a - this.y1);
    this.y1 = a;
    this.h2 = b;
    this.lp += this.l * (b - this.lp);
    return this.lp;
  }
}

interface Drop {
  phase: number;
  step: number;
  rise: number;
  amp: number;
  fall: number;
  left: number;
  right: number;
}

/** Drops a second, on average, and their pitch. */
export const RAIN = { drops: 55, low: 1100, high: 4200, bed: 0.55 } as const;

/**
 * Rain, in stereo: a pink bed with its lows and highs taken off (the patter far away), under drops
 * that arrive at random (a Poisson process), each a short ring whose pitch rises a little as it dies,
 * placed somewhere between the speakers. Most are soft, a few are close.
 */
export class Rain {
  private bedL: Pink;
  private bedR: Pink;
  private filterL: Band;
  private filterR: Band;
  private random: () => number;
  private drops: Drop[] = [];
  /** How many drops have fallen so far. */
  started = 0;
  private readonly chance: number;
  private readonly rate: number;
  constructor(seed: number, rate: number) {
    this.bedL = new Pink(seed ^ 0x51ed);
    this.bedR = new Pink(seed ^ 0x2c1b);
    this.filterL = new Band(rate, 300, 7000);
    this.filterR = new Band(rate, 300, 7000);
    this.random = uniform(seed ^ 0x7a3d);
    this.chance = RAIN.drops / rate;
    this.rate = rate;
  }
  private u() {
    return (this.random() + 1) / 2;
  }
  fill(left: Float32Array, right: Float32Array, from = 0, to = left.length) {
    for (let i = from; i < to; i++) {
      if (this.u() < this.chance && this.drops.length < 24) {
        const hz = RAIN.low * (RAIN.high / RAIN.low) ** this.u();
        const ms = 2 + 7 * this.u();
        const pan = 0.12 + 0.76 * this.u();
        const amp = 0.04 + 0.5 * this.u() ** 4;
        this.started++;
        this.drops.push({
          phase: 0,
          step: (2 * Math.PI * hz) / this.rate,
          // About a third higher by the time it has rung out.
          rise: Math.exp(90 / (ms * this.rate)),
          amp,
          fall: Math.exp(-1000 / (ms * this.rate)),
          left: Math.cos((pan * Math.PI) / 2),
          right: Math.sin((pan * Math.PI) / 2),
        });
      }
      let l = RAIN.bed * this.filterL.next(this.bedL.next());
      let r = RAIN.bed * this.filterR.next(this.bedR.next());
      for (let k = this.drops.length - 1; k >= 0; k--) {
        const d = this.drops[k];
        const s = d.amp * Math.sin(d.phase);
        l += s * d.left;
        r += s * d.right;
        d.phase += d.step;
        d.step *= d.rise;
        d.amp *= d.fall;
        if (d.amp < 1e-4) this.drops.splice(k, 1);
      }
      left[i] = l;
      right[i] = r;
    }
  }
}

/** `seconds` of a sound in stereo at `rate`, straight from its generator (not yet looped or levelled). */
export function render(kind: Kind, rate: number, seconds: number, seed = 1): [Float32Array, Float32Array] {
  const n = Math.max(1, Math.round(seconds * rate));
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  if (kind === 'rain') {
    new Rain(seed, rate).fill(left, right);
    return [left, right];
  }
  const make = (s: number): Source => (kind === 'pink' ? new Pink(s) : kind === 'brown' ? new Brown(s, rate) : new White(s));
  // Each side its own noise: wide, not in the middle of the head.
  const a = make(seed * 2 + 1);
  const b = make(seed * 2 + 2);
  for (let i = 0; i < n; i++) left[i] = a.next();
  for (let i = 0; i < n; i++) right[i] = b.next();
  return [left, right];
}

// ── The loop ────────────────────────────────────────────────────────────────────────────

/** How long each loop is: rain longer, so its drops don't come round again too soon. */
export const LOOP_SECONDS: Record<Kind, number> = { white: 20, pink: 30, brown: 30, rain: 40 };
/** The crossfade at the seam. */
export const SEAM = 2;

/**
 * `length` samples that loop without a seam, from `x` (at least `length + fade` long): the head fades
 * in while the samples after the end fade out, equal power, so where the loop comes round the
 * sound goes on as it was generated.
 */
export function seamless(x: Float32Array, length: number, fade: number): Float32Array {
  if (x.length < length + fade) throw new RangeError('too short for its seam');
  const out = x.slice(0, length);
  for (let i = 0; i < fade; i++) {
    const t = (i + 0.5) / fade;
    out[i] = x[i] * Math.sin((t * Math.PI) / 2) + x[length + i] * Math.cos((t * Math.PI) / 2);
  }
  return out;
}

/** Every sound this loud (integrated, BS.1770), unless its peaks would pass the ceiling first. */
export const LOUDNESS = -18;
export const PEAK = 0.89;

export interface Loop {
  channels: [Float32Array, Float32Array];
  /** Its loudness after levelling, LUFS. */
  lufs: number;
  /** The gain it got. */
  gain: number;
}

/** A sound's loop at `rate`: rendered, seamed and levelled. */
export function makeLoop(kind: Kind, rate: number, seconds = LOOP_SECONDS[kind], seed = 1): Loop {
  const length = Math.round(seconds * rate);
  const fade = Math.round(SEAM * rate);
  const raw = render(kind, rate, (length + fade) / rate + 0.001, seed);
  const channels = raw.map((x) => seamless(x, length, fade)) as [Float32Array, Float32Array];
  const meter = new Meter(2, rate);
  meter.add(channels);
  const measured = meter.result().integrated;
  let peak = 0;
  for (const x of channels) for (let i = 0; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]));
  const want = Number.isFinite(measured) ? 10 ** ((LOUDNESS - measured) / 20) : 1;
  const gain = peak > 0 ? Math.min(want, PEAK / peak) : 1;
  for (const x of channels) for (let i = 0; i < x.length; i++) x[i] *= gain;
  return { channels, gain, lufs: measured + 20 * Math.log10(gain) };
}

// ── Volume and the sleep timer ──────────────────────────────────────────────────────────

/** The slider's 0–100 as a gain: squared, so its middle sounds like the middle. */
export const volumeGain = (percent: number) => (Math.max(0, Math.min(100, percent)) / 100) ** 2;

export const TIMERS = [0, 15, 30, 45, 60, 90] as const;
export type Timer = (typeof TIMERS)[number];
/** The fade at the timer's end, seconds. */
export const FADE_OUT = 30;

/** When the fade starts and the sound ends, on the audio clock, for a timer started at `now`. */
export function sleepPlan(now: number, minutes: number): { fadeFrom: number; end: number } | null {
  if (!minutes) return null;
  const end = now + minutes * 60;
  return { fadeFrom: Math.max(now, end - FADE_OUT), end };
}

/** "29:41", "1:05:00": a countdown. */
export function countdown(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
}

// ── The spectrum ────────────────────────────────────────────────────────────────────────

/** An in-place radix-2 FFT (the length a power of two). */
export function fft(re: Float64Array, im: Float64Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const angle = (-2 * Math.PI) / len;
    const wr = Math.cos(angle);
    const wi = Math.sin(angle);
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k;
        const b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci;
        const ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
        const nr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = nr;
      }
    }
  }
}

export interface Spectrum {
  /** Power spectral density per bin (linear, relative), bins `rate / size` apart. */
  power: Float64Array;
  rate: number;
  size: number;
}

/** Welch's method: Hann windows of `size`, half overlapping, their power averaged. */
export function spectrum(x: Float32Array, rate: number, size = 8192): Spectrum {
  const window = new Float64Array(size);
  for (let i = 0; i < size; i++) window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size);
  const power = new Float64Array(size / 2 + 1);
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  let frames = 0;
  for (let start = 0; start + size <= x.length; start += size / 2) {
    for (let i = 0; i < size; i++) {
      re[i] = x[start + i] * window[i];
      im[i] = 0;
    }
    fft(re, im);
    for (let k = 0; k <= size / 2; k++) power[k] += re[k] * re[k] + im[k] * im[k];
    frames++;
  }
  if (frames) for (let k = 0; k < power.length; k++) power[k] /= frames;
  return { power, rate, size };
}

/** The mean density between two frequencies, in dB. */
export function bandDb(s: Spectrum, lo: number, hi: number): number {
  const hz = s.rate / s.size;
  let a = Math.max(1, Math.ceil(lo / hz));
  let b = Math.min(s.power.length - 1, Math.floor(hi / hz));
  // A band narrower than a bin: the bin nearest its middle.
  if (b < a) a = b = Math.min(s.power.length - 1, Math.max(1, Math.round(Math.sqrt(lo * hi) / hz)));
  let sum = 0;
  for (let k = a; k <= b; k++) sum += s.power[k];
  const mean = sum / (b - a + 1);
  return mean > 0 ? 10 * Math.log10(mean) : -Infinity;
}

/** Third-octave centres from 31.5 Hz to 16 kHz. */
export const THIRDS = Array.from({ length: 28 }, (_, i) => 1000 * 2 ** ((i - 15) / 3));

/** The density in each third-octave band (dB), for the picture. */
export const thirds = (s: Spectrum) => THIRDS.map((c) => bandDb(s, c * 2 ** (-1 / 6), c * 2 ** (1 / 6)));

/** Where most of a sound is: the lowest and highest third-octave centres within `within` dB of its
 *  strongest band. */
export function span(bands: number[], within = 6): [number, number] {
  const top = Math.max(...bands);
  const lo = bands.findIndex((d) => d >= top - within);
  const hi = bands.findLastIndex((d) => d >= top - within);
  return [THIRDS[lo], THIRDS[hi]];
}

/** A frequency as it's said: "200 Hz", "1.6 kHz" (two figures). */
export function hertz(hz: number, mark: '.' | ',' = '.'): string {
  const round = (v: number) => Number(v.toPrecision(2));
  return hz < 1000 ? `${round(hz)} Hz` : `${String(round(hz / 1000)).replace('.', mark)} kHz`;
}

/** The spectrum's slope between `lo` and `hi`, dB an octave: a least-squares line through the thirds. */
export function slope(s: Spectrum, lo = 100, hi = 8000): number {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const c of THIRDS) {
    if (c < lo || c > hi) continue;
    xs.push(Math.log2(c));
    ys.push(bandDb(s, c * 2 ** (-1 / 6), c * 2 ** (1 / 6)));
  }
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (ys[i] - my);
    den += (xs[i] - mx) ** 2;
  }
  return num / den;
}
