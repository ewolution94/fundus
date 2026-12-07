// How the tuner hears a note: YIN (de Cheveigné and Kawahara, 2002) on a window of the microphone's
// samples (the difference function, its cumulative mean normalised form, the first dip under a
// threshold, a parabola through it), the frequency as a note against A4 (415–466 Hz), and the cents
// it's off, from the nearest semitone or from an instrument's nearest string. Plain TypeScript with
// erasable types and no DOM, so the tests run it on synthetic sines.

// ── Notes ───────────────────────────────────────────────────────────────────────────────

export type Names = 'en' | 'de';

/** The twelve names as English players write them (the fonts here have no sharp or flat sign). */
const EN = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];
/** And German ones: B is H, B flat is B, and the sharps and flats are sung (Cis, Es …). */
const DE = ['C', 'Cis', 'D', 'Es', 'E', 'F', 'Fis', 'G', 'Gis', 'A', 'B', 'H'];

export const A4_MIN = 415;
export const A4_MAX = 466;
export const A4_DEFAULT = 440;

/** A4 as typed or stepped, kept in its range and to a tenth; 440 when it isn't a number. */
export function clampA4(hz: number): number {
  if (!Number.isFinite(hz)) return A4_DEFAULT;
  return Math.round(Math.min(A4_MAX, Math.max(A4_MIN, hz)) * 10) / 10;
}

/** A frequency as a MIDI note number with its fraction (69 is A4). */
export const midiOf = (hz: number, a4 = A4_DEFAULT) => 69 + 12 * Math.log2(hz / a4);

/** A MIDI note number's frequency. */
export const hzOf = (midi: number, a4 = A4_DEFAULT) => a4 * 2 ** ((midi - 69) / 12);

/** A MIDI note's name and octave, in scientific pitch (C4 is middle C, 60). */
export function nameOf(midi: number, names: Names = 'en'): { name: string; octave: number } {
  const m = Math.round(midi);
  return { name: (names === 'de' ? DE : EN)[((m % 12) + 12) % 12], octave: Math.floor(m / 12) - 1 };
}

/** "E2", "Bb3", "H3": a note as it's labelled. */
export const label = (midi: number, names: Names = 'en') => {
  const n = nameOf(midi, names);
  return `${n.name}${n.octave}`;
};

/** MIDI numbers of notes written "E2", "Bb3" (English names). */
export function parseNote(text: string): number {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(text.trim());
  if (!m) return NaN;
  const base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1] as 'C'];
  return 12 * (Number(m[3]) + 1) + base + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}

export type Preset = 'chromatic' | 'guitar' | 'bass' | 'ukulele' | 'violin';

/** The strings of each instrument, low to high as they're usually listed (the ukulele's G is high). */
export const PRESETS: Record<Preset, number[]> = {
  chromatic: [],
  guitar: ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'].map(parseNote),
  bass: ['E1', 'A1', 'D2', 'G2'].map(parseNote),
  ukulele: ['G4', 'C4', 'E4', 'A4'].map(parseNote),
  violin: ['G3', 'D4', 'A4', 'E5'].map(parseNote),
};

/** What the tuner shows for a frequency. */
export interface Reading {
  hz: number;
  /** The note it's tuned against: the nearest semitone, or the nearest string. */
  midi: number;
  name: string;
  octave: number;
  /** How far off, −50…+50 for a semitone; a string can be further off. */
  cents: number;
  /** The target's frequency. */
  target: number;
  /** Which string, for an instrument; −1 for chromatic. */
  string: number;
}

/** Within this many cents a note counts as in tune. */
export const IN_TUNE = 5;

/** The reading for `hz`: against the nearest semitone, or the nearest of `strings` (MIDI numbers). */
export function read(hz: number, a4 = A4_DEFAULT, strings: number[] = [], names: Names = 'en'): Reading {
  const m = midiOf(hz, a4);
  let midi = Math.round(m);
  let string = -1;
  if (strings.length) {
    string = 0;
    for (let i = 1; i < strings.length; i++) if (Math.abs(m - strings[i]) < Math.abs(m - strings[string])) string = i;
    midi = strings[string];
  }
  const n = nameOf(midi, names);
  return { hz, midi, name: n.name, octave: n.octave, cents: (m - midi) * 100, target: hzOf(midi, a4), string };
}

/** −50…+50 as the needle shows it: further off rests at the end. */
export const needle = (cents: number) => Math.max(-50, Math.min(50, cents));

// ── Pitch ───────────────────────────────────────────────────────────────────────────────

/** The quietest sound the tuner listens to, per gate setting, as RMS in dBFS. */
export const GATES = { low: -60, mid: -48, high: -36 } as const;
export type Gate = keyof typeof GATES;

/** The RMS of a window in dBFS. */
export function rmsDb(x: Float32Array): number {
  let s = 0;
  for (let i = 0; i < x.length; i++) s += x[i] * x[i];
  const r = Math.sqrt(s / Math.max(1, x.length));
  return r > 0 ? 20 * Math.log10(r) : -Infinity;
}

/**
 * The part of a window with sound in it: from the first to the last block of 128 samples within 30 dB
 * of the loudest, trimmed to the sample where it meets silence. A short note (a pluck's start, a beep)
 * isn't diluted by the silence around it, and a held one keeps the whole window.
 */
export function sounding(x: Float32Array, block = 128, range = 30): Float32Array {
  const n = Math.floor(x.length / block);
  if (n < 2) return x;
  const energy = new Float64Array(n);
  let max = 0;
  for (let b = 0; b < n; b++) {
    let s = 0;
    for (let i = b * block; i < (b + 1) * block; i++) s += x[i] * x[i];
    energy[b] = s;
    if (s > max) max = s;
  }
  if (max === 0) return x;
  const floor = max * 10 ** (-range / 10);
  let first = 0;
  while (energy[first] < floor) first++;
  let last = n - 1;
  while (energy[last] < floor) last--;
  // A held note keeps it all.
  if (first === 0 && last === n - 1) return x;
  // Around silence, to the sample: leading zeros would blur YIN's dip at the true period.
  let start = first * block;
  let end = last === n - 1 ? x.length : (last + 1) * block;
  let peak = 0;
  for (let i = start; i < end; i++) peak = Math.max(peak, Math.abs(x[i]));
  const quiet = peak * 0.05;
  for (let i = 0; i < block && Math.abs(x[start]) < quiet; i++) start++;
  for (let i = 0; i < block && Math.abs(x[end - 1]) < quiet; i++) end--;
  return x.subarray(start, end);
}

/**
 * The shortest sound worth reading: 512 samples at 44.1 kHz (11.6 ms), the same time at any rate.
 * A Bluetooth headset in a call runs the page's audio at 16 kHz, where 512 samples would be 32 ms
 * and a short note (Chromium's fake microphone beeps for 20 ms) was never read.
 */
export const shortest = (rate: number) => Math.min(512, Math.round(rate * (512 / 44100)));

export interface Pitch {
  hz: number;
  /** 1 − the dip's depth: near 1 for a clean tone, lower in noise. */
  clarity: number;
}

/**
 * YIN on `x` (2048–4096 samples): the first lag whose normalised difference dips under `threshold`,
 * refined to the bottom of its dip and by a parabola; null when nothing dips (noise, a chord, silence).
 */
export function yin(x: Float32Array, rate: number, { threshold = 0.15, minHz = 30, maxHz = 2000 } = {}): Pitch | null {
  const W = Math.floor(x.length / 2);
  const tauMin = Math.max(2, Math.floor(rate / maxHz));
  const tauMax = Math.min(W - 1, Math.ceil(rate / minHz));
  if (tauMax <= tauMin + 2) return null;
  // The difference function d(τ) = Σ (x[j] − x[j + τ])² over the first half.
  const d = new Float64Array(tauMax + 2);
  for (let tau = 1; tau <= tauMax + 1; tau++) {
    let s = 0;
    for (let j = 0; j < W; j++) {
      const v = x[j] - x[j + tau];
      s += v * v;
    }
    d[tau] = s;
  }
  // Its cumulative mean normalised form d′(τ) = d(τ) · τ / Σ d(1…τ).
  const n = new Float64Array(tauMax + 2);
  n[0] = 1;
  let run = 0;
  for (let tau = 1; tau <= tauMax + 1; tau++) {
    run += d[tau];
    n[tau] = run > 0 ? (d[tau] * tau) / run : 1;
  }
  let tau = -1;
  for (let t = tauMin; t <= tauMax; t++) {
    if (n[t] < threshold) {
      while (t + 1 <= tauMax && n[t + 1] < n[t]) t++;
      tau = t;
      break;
    }
  }
  if (tau < 0) return null;
  // A parabola through the raw difference around the dip finds its bottom between samples.
  const a = d[tau - 1];
  const b = d[tau];
  const c = d[tau + 1];
  const denom = a - 2 * b + c;
  const shift = denom > 0 ? Math.max(-1, Math.min(1, (a - c) / (2 * denom))) : 0;
  return { hz: rate / (tau + shift), clarity: 1 - n[tau] };
}

/**
 * Steadies the readings: the median of the last few, and a jump of more than a semitone and a half
 * only once two readings agree (a pluck's first instant is often an octave off).
 */
export class Steady {
  private recent: number[] = [];
  private pending: number | null = null;
  private readonly size: number;

  constructor(size = 5) {
    this.size = size;
  }

  push(hz: number): number {
    const last = this.recent.at(-1);
    if (last !== undefined && Math.abs(12 * Math.log2(hz / last)) > 1.5) {
      // A jump: wait for a second reading near it.
      if (this.pending !== null && Math.abs(12 * Math.log2(hz / this.pending)) <= 1.5) {
        this.recent = [this.pending, hz];
        this.pending = null;
      } else {
        this.pending = hz;
        return this.value();
      }
    } else {
      this.pending = null;
      this.recent.push(hz);
      if (this.recent.length > this.size) this.recent.shift();
    }
    return this.value();
  }

  value(): number {
    if (!this.recent.length) return NaN;
    const s = [...this.recent].sort((a, b) => a - b);
    return s[Math.floor(s.length / 2)];
  }

  clear() {
    this.recent = [];
    this.pending = null;
  }
}
