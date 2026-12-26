// F-308 Trim a song's arithmetic, which Song to video (F-309) shares: the beat grid and its bars, an
// edge put on a bar, a beat or any moment, positions as people count them ("9", "9.3"), the window
// the waveform shows, the fades and the samples a cut holds. Plain TypeScript with erasable types and
// no DOM, so the tests run it as it is.

import { parseTime, type Span } from '../trim/trim.ts';

export { formatLength, formatTime, isTrimmed, parseTime, spanKey, whole, type Span } from '../trim/trim.ts';

// ── The grid ────────────────────────────────────────────────────────────────────────────

/** Where the bars fall: the tempo, the seconds to a bar line (0 ≤ offset < one bar), beats in a bar. */
export interface Grid {
  bpm: number;
  offset: number;
  beats: number;
}
/** What the edges sit on: any moment, a beat, a bar. */
export type Step = 'time' | 'beat' | 'bar';

export const BPM_MIN = 30;
export const BPM_MAX = 300;
export const METERS = [3, 4, 6] as const;

export const beatSec = (g: Grid) => 60 / g.bpm;
export const barSec = (g: Grid) => beatSec(g) * g.beats;
export const stepSec = (g: Grid, step: Step) => (step === 'bar' ? barSec(g) : beatSec(g));

const ms = (t: number) => Math.round(t * 1e6) / 1e6;

/** The same grid with a bar line at `t`. */
export function barLineAt(g: Grid, t: number): Grid {
  const bar = barSec(g);
  const offset = t - Math.floor(t / bar + 1e-9) * bar;
  return { ...g, offset: ms(Math.max(0, offset)) };
}

/** Another tempo or metre, bar 1 staying where it is. */
export function regrid(g: Grid, change: Partial<Pick<Grid, 'bpm' | 'beats'>>): Grid {
  return barLineAt({ ...g, ...change }, g.offset);
}

/** The nearest place an edge may sit: a line of the grid, or the song's own start and end. */
export function snapTo(t: number, g: Grid, step: Step, duration: number): number {
  const at = Math.min(duration, Math.max(0, t));
  if (step === 'time') return duration - at < 0.0005 ? duration : Math.round(at * 1000) / 1000;
  const s = stepSec(g, step);
  const line = g.offset + Math.round((at - g.offset) / s) * s;
  let best = at < duration / 2 ? 0 : duration;
  for (const c of [0, line, duration]) if (c >= 0 && c <= duration && Math.abs(c - at) < Math.abs(best - at)) best = c;
  return best === duration ? duration : ms(best);
}

/** The grid line before or after `t` (the step buttons and the arrow keys). */
export function lineFrom(t: number, dir: 1 | -1, g: Grid, step: Step, duration: number): number {
  const s = stepSec(g, step);
  const x = (t - g.offset) / s;
  const n = dir > 0 ? Math.floor(x + 1e-4) + 1 : Math.ceil(x - 1e-4) - 1;
  return ms(Math.min(duration, Math.max(0, g.offset + n * s)));
}

/** The shortest part kept. */
export const MIN_SPAN = 0.05;

/** Moves one edge to `to`, on the grid when there's one, never past the other edge. */
export function moveEdge(span: Span, edge: 'start' | 'end', to: number, duration: number, g: Grid, step: Step): Span {
  if (!Number.isFinite(to)) return span;
  const least = Math.min(MIN_SPAN, duration);
  let t = snapTo(to, g, step, duration);
  if (edge === 'start') {
    if (t > span.end - least) t = step === 'time' ? span.end - least : lineFrom(span.end, -1, g, step, duration);
    return { start: Math.max(0, t), end: span.end };
  }
  if (t < span.start + least) t = step === 'time' ? span.start + least : lineFrom(span.start, 1, g, step, duration);
  return { start: span.start, end: Math.min(duration, t) };
}

/** An edge put at the playhead. Past the other edge, that one comes along, the part as long as it was. */
export function putEdge(span: Span, edge: 'start' | 'end', head: number, duration: number, g: Grid, step: Step): Span {
  const t = snapTo(head, g, step, duration);
  const length = span.end - span.start;
  if (edge === 'start' && t > span.end - MIN_SPAN) {
    const start = Math.min(t, Math.max(0, duration - MIN_SPAN));
    return { start, end: Math.min(duration, start + length) };
  }
  if (edge === 'end' && t < span.start + MIN_SPAN) {
    const end = Math.max(t, Math.min(duration, MIN_SPAN));
    return { start: Math.max(0, end - length), end };
  }
  return moveEdge(span, edge, t, duration, g, step);
}

/** Both edges put on the grid (after its tempo or its bar 1 moved); the whole song stays whole. */
export function resnap(span: Span, duration: number, g: Grid, step: Step): Span {
  if (step === 'time') return span;
  const start = span.start <= 0.001 ? 0 : snapTo(span.start, g, step, duration);
  const end = span.end >= duration - 0.001 ? duration : snapTo(span.end, g, step, duration);
  if (end - start >= MIN_SPAN) return { start, end };
  const next = lineFrom(start, 1, g, step, duration);
  return next - start >= MIN_SPAN ? { start, end: next } : { start: lineFrom(end, -1, g, step, duration), end };
}

// ── Positions as people count them ──────────────────────────────────────────────────────

/** How far off its line an edge may be and still count as on it, in steps (an MP3 begins with a few
 *  hundredths of silence; that isn't a bar of its own). */
const SLACK = 0.06;

/** The bar or beat (from 0) a moment is called by: the one it falls in; for the end, the one it stops
 *  at (29 to 37 is eight bars), or with `last` the last one kept (nine). */
const nth = (x: number, edge: 'start' | 'end', last: boolean) => (edge === 'start' ? Math.floor(x + SLACK) : Math.ceil(x - SLACK) - (last ? 1 : 0));

/** The bar (from 1) and beat a moment is called by. */
export function place(t: number, g: Grid, edge: 'start' | 'end' = 'start', last = false): { bar: number; beat: number } {
  const i = nth((t - g.offset) / beatSec(g), edge, last);
  const bar = Math.floor(i / g.beats);
  return { bar: bar + 1, beat: i - bar * g.beats + 1 };
}

/** "9" on bars, "9.3" on beats. The end names the bar or beat it stops at, or with `last` the last kept. */
export function formatPlace(t: number, g: Grid, step: 'beat' | 'bar', edge: 'start' | 'end' = 'start', last = false): string {
  if (step === 'beat') {
    const p = place(t, g, edge, last);
    return `${p.bar}.${p.beat}`;
  }
  return String(nth((t - g.offset) / barSec(g), edge, last) + 1);
}

/** The moment someone typed: "9" or "9.3" (the end: where that bar or beat starts, or with
 *  `last` where it's over), or a time ("1:05.3"). */
export function parsePlace(text: string, g: Grid, edge: 'start' | 'end', last = false): number {
  const over = edge === 'end' && last;
  const s = text.trim();
  if (s.includes(':')) return parseTime(s);
  const m = /^(\d{1,5})(?:[.,](\d{1,2}))?$/.exec(s);
  if (!m) return NaN;
  const bar = Number(m[1]);
  const beat = m[2] === undefined ? (over ? g.beats : 1) : Number(m[2]);
  if (beat < 1 || beat > g.beats) return NaN;
  return Math.max(0, g.offset + ((bar - 1) * g.beats + beat - (over ? 0 : 1)) * beatSec(g));
}

/** How many bars or beats a part is, to a tenth. */
export const countOf = (span: Span, g: Grid, step: 'beat' | 'bar') => Math.round(((span.end - span.start) / stepSec(g, step)) * 10) / 10;

// ── The window the waveform shows ───────────────────────────────────────────────────────

/** The closest look: two seconds across. */
export const MIN_VIEW = 2;

export const zoomed = (v: Span, duration: number) => v.end - v.start < duration - 0.001;

/** The window `factor` times as close (under 1: further away), `around` staying where it is. */
export function zoomBy(v: Span, factor: number, around: number, duration: number): Span {
  const now = v.end - v.start;
  const size = Math.min(duration, Math.max(Math.min(MIN_VIEW, duration), now / factor));
  const share = Math.min(1, Math.max(0, (around - v.start) / Math.max(1e-6, now)));
  return panTo(size, around - share * size, duration);
}

/** A window `size` long from `start` on, kept inside the song. */
export function panTo(size: number, start: number, duration: number): Span {
  const from = Math.max(0, Math.min(duration - size, start));
  return { start: from, end: Math.min(duration, from + size) };
}

/** The ruler's marks: the small ones, and the ones with a number, `room` pixels apart at least. */
export function ruler(view: Span, width: number, g: Grid, step: Step, room = 44): { every: number; label: number; from: number } {
  const perPx = (view.end - view.start) / Math.max(1, width);
  if (step === 'time') {
    const STEPS = [0.1, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600];
    const label = STEPS.find((s) => s / perPx >= room) ?? 1800;
    const every = STEPS.find((s) => s < label && s / perPx >= 6 && Math.abs(label / s - Math.round(label / s)) < 1e-6) ?? label;
    return { every, label, from: 0 };
  }
  const bar = barSec(g);
  let bars = 1;
  while ((bar * bars) / perPx < room) bars *= 2;
  const label = bar * bars;
  const every = [beatSec(g), bar].find((s) => s / perPx >= 6) ?? label;
  return { every, label, from: g.offset };
}

// ── The fades and the samples ───────────────────────────────────────────────────────────

export const FADES_IN = [0, 1, 3, 5] as const;
export const FADES_OUT = [0, 2, 5, 10] as const;

export interface Fades {
  in: number;
  out: number;
}

/** The fades as this part can hold them: together never longer than it. */
export function fitFades(f: Fades, length: number): Fades {
  const sum = f.in + f.out;
  const k = sum > length && sum > 0 ? length / sum : 1;
  return { in: f.in * k, out: f.out * k };
}

/** How loud the part is `t` seconds into it, 0–1. */
export function gainAt(t: number, length: number, f: Fades): number {
  const a = f.in > 0 ? Math.min(1, Math.max(0, t / f.in)) : 1;
  const b = f.out > 0 ? Math.min(1, Math.max(0, (length - t) / f.out)) : 1;
  return Math.min(a, b);
}

/** The part's samples, faded: copies, the song's own stay as they are. */
export function samplesOf(channels: Float32Array[], span: Span, fades: Fades, rate: number): Float32Array[] {
  const length = channels[0]?.length ?? 0;
  const from = Math.min(length, Math.max(0, Math.round(span.start * rate)));
  const to = Math.min(length, Math.max(from, Math.round(span.end * rate)));
  const n = to - from;
  const f = fitFades(fades, n / rate);
  const fadeIn = Math.min(n, Math.round(f.in * rate));
  const fadeOut = Math.min(n, Math.round(f.out * rate));
  return channels.map((c) => {
    const out = c.slice(from, to);
    for (let i = 0; i < fadeIn; i++) out[i] *= i / fadeIn;
    for (let i = 0; i < fadeOut; i++) out[n - 1 - i] *= i / fadeOut;
    return out;
  });
}
