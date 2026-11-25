// F-603's piano rolls on a canvas: the small one in each lane (the whole song across its width) and
// the big one under a lane (keys or drum names at the left, bars numbered, scrolled sideways). Ink
// on the page's ground; notes sounding while it plays under the highlighter.

import { drumName } from './gm.ts';
import { noteName, type MiddleC, type Note } from './midi.ts';

export interface Colors {
  ink: string;
  ink2: string;
  rule: string;
  mark: string;
  markInk: string;
  sunk: string;
  card: string;
  bg: string;
}

export interface Roll {
  notes: Note[];
  low: number;
  high: number;
  drums: boolean;
  /** The drum keys used, for a drum lane's rows. */
  drumKeys: number[];
}

const BLACK = new Set([1, 3, 6, 8, 10]);
const MONO = "'Martian Mono Variable', ui-monospace, Menlo, monospace";
const SANS = "'Schibsted Grotesk Variable', 'Helvetica Neue', Arial, sans-serif";

/** Which bars get a line (or a number) so they stand at least `min` pixels apart. */
export function barStep(barPx: number, min: number): number {
  for (const s of [1, 2, 4, 8, 16, 32, 64, 128]) if (barPx * s >= min) return s;
  return 256;
}

/** The first note that may still sound at `tick` (notes sorted by start; `longest` the longest). */
function firstFrom(notes: Note[], tick: number, longest: number): number {
  let lo = 0;
  let hi = notes.length;
  const from = tick - longest;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (notes[mid].tick < from) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export const longestOf = (notes: Note[]) => notes.reduce((m, n) => Math.max(m, n.len), 0);

interface Rows {
  /** Top to bottom. */
  keys: number[];
  index: Map<number, number>;
}

/** The rows a roll shows, top to bottom: drum keys used, or semitones around the range (at least
 *  `min` of them, centred). */
export function rowsOf(r: Roll, min: number, pad = 0): Rows {
  let keys: number[];
  if (r.drums) keys = [...r.drumKeys].sort((a, c) => c - a);
  else {
    let lo = r.low - pad;
    let hi = r.high + pad;
    const span = hi - lo + 1;
    if (span < min) {
      lo -= Math.floor((min - span) / 2);
      hi = lo + min - 1;
    }
    lo = Math.max(0, lo);
    hi = Math.min(127, Math.max(hi, lo + Math.min(min, 128) - 1));
    keys = [];
    for (let k = hi; k >= lo; k--) keys.push(k);
  }
  return { keys, index: new Map(keys.map((k, i) => [k, i])) };
}

function grid(ctx: CanvasRenderingContext2D, bars: number[], x: (t: number) => number, top: number, bottom: number, step: number, c: Colors, from = 0, to = Infinity) {
  ctx.lineWidth = 1;
  for (let i = 0; i < bars.length; i++) {
    if (i % step) continue;
    const px = Math.round(x(bars[i])) + 0.5;
    if (px < from || px > to) continue;
    ctx.strokeStyle = i % (step * 4) === 0 ? c.ink2 : c.rule;
    ctx.globalAlpha = i % (step * 4) === 0 ? 0.35 : 1;
    ctx.beginPath();
    ctx.moveTo(px, top);
    ctx.lineTo(px, bottom);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/**
 * The small roll: the whole song across `w` × `h` (CSS pixels, drawn at `dpr`). Without `at` it's
 * the still picture; with it, the playhead and the notes sounding there.
 */
export function paintMini(ctx: CanvasRenderingContext2D, w: number, h: number, r: Roll, end: number, bars: number[], c: Colors, dim: boolean, at: number | null, longest: number) {
  const pad = 4;
  const rows = rowsOf(r, r.drums ? 3 : 13);
  const rowH = (h - 2 * pad) / Math.max(rows.keys.length, r.drums ? 3 : 1);
  const drumTop = r.drums ? (h - 2 * pad - rowH * rows.keys.length) / 2 : 0;
  const noteH = Math.max(1.5, Math.min(rowH - (rowH > 5 ? 1 : 0), 7));
  const x = (t: number) => (t / Math.max(1, end)) * w;
  const y = (key: number) => pad + drumTop + (rows.index.get(key) ?? 0) * rowH + (rowH - noteH) / 2;
  if (at === null) {
    ctx.clearRect(0, 0, w, h);
    const barPx = bars.length > 1 ? x(bars[1]) - x(bars[0]) : w;
    grid(ctx, bars, x, 0, h, barStep(barPx, 7), c);
    ctx.fillStyle = dim ? c.ink2 : c.ink;
    ctx.globalAlpha = dim ? 0.5 : 1;
    for (const n of r.notes) ctx.fillRect(x(n.tick), y(n.key), Math.max(1, x(n.len)), noteH);
    ctx.globalAlpha = 1;
    return;
  }
  const px = x(at);
  ctx.fillStyle = c.mark;
  ctx.strokeStyle = c.markInk;
  ctx.lineWidth = 1;
  for (let i = firstFrom(r.notes, at, longest); i < r.notes.length; i++) {
    const n = r.notes[i];
    if (n.tick > at) break;
    if (n.tick + n.len < at) continue;
    const nx = x(n.tick);
    const nw = Math.max(2, x(n.len));
    ctx.fillRect(nx, y(n.key) - 1, nw, noteH + 2);
    ctx.strokeRect(nx + 0.5, y(n.key) - 0.5, nw - 1, noteH + 1);
  }
  ctx.fillStyle = c.ink;
  ctx.fillRect(Math.round(px), 0, 1.5, h);
}

export interface Big {
  w: number;
  /** Notes area width at this zoom, and how far it's scrolled. */
  full: number;
  scroll: number;
  rowH: number;
  gutter: number;
  ruler: number;
}

export const bigRows = (r: Roll) => rowsOf(r, 25, 2);
export const bigRowH = (r: Roll) => (r.drums ? 16 : Math.max(5, Math.min(12, Math.round(300 / bigRows(r).keys.length))));
/** The names' column: drum names need room, but at most a third of a narrow roll. */
export const bigGutter = (r: Roll, width = 1000) => (r.drums ? Math.round(Math.min(136, Math.max(84, width * 0.3))) : 46);
export const RULER = 20;

/** The big roll's visible window: the gutter fixed at the left, the notes scrolled by `scroll`. */
export function paintBig(ctx: CanvasRenderingContext2D, b: Big, h: number, r: Roll, end: number, bars: number[], c: Colors, dim: boolean, at: number | null, middleC: MiddleC, longest: number) {
  const rows = bigRows(r);
  const { w, full, scroll, rowH, gutter, ruler } = b;
  const x = (t: number) => gutter + (t / Math.max(1, end)) * full - scroll;
  const y = (i: number) => ruler + i * rowH;
  ctx.clearRect(0, 0, w, h);

  // Rows: the black keys (or every other drum) on the sunk ground.
  ctx.fillStyle = c.sunk;
  rows.keys.forEach((k, i) => {
    if (r.drums ? i % 2 === 1 : BLACK.has(k % 12)) ctx.fillRect(gutter, y(i), w - gutter, rowH);
  });
  // A line under each C (each octave), or between drum rows.
  ctx.fillStyle = c.rule;
  rows.keys.forEach((k, i) => {
    if (r.drums || k % 12 === 0) ctx.fillRect(gutter, Math.round(y(i + 1)) - 1, w - gutter, 1);
  });

  // Bars: lines, and numbers in the ruler.
  const barPx = bars.length > 1 ? x(bars[1]) - x(bars[0]) : full;
  const step = barStep(barPx, 30);
  grid(ctx, bars, x, ruler, h, barStep(barPx, 8), c, gutter, w);
  ctx.font = `10px ${MONO}`;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = c.ink2;
  for (let i = 0; i < bars.length - 1; i += step) {
    const px = x(bars[i]);
    if (px < gutter - 1 || px > w) continue;
    ctx.fillText(String(i + 1), px + 3, ruler / 2);
  }
  ctx.fillStyle = c.ink;
  ctx.fillRect(gutter, ruler - 1.5, w - gutter, 1.5);

  // Notes in view, louder ones darker.
  const t0 = ((scroll - 2) / full) * end;
  const t1 = ((scroll + w - gutter + 2) / full) * end;
  const noteH = Math.max(3, rowH - 1);
  for (let i = firstFrom(r.notes, t0, longest); i < r.notes.length; i++) {
    const n = r.notes[i];
    if (n.tick > t1) break;
    if (n.tick + n.len < t0) continue;
    const row = rows.index.get(n.key);
    if (row === undefined) continue;
    const nx = x(n.tick);
    const nw = Math.max(r.drums ? 4 : 2, (n.len / end) * full - 1);
    const sounding = at !== null && n.tick <= at && n.tick + n.len >= at;
    ctx.globalAlpha = sounding ? 1 : (dim ? 0.45 : 1) * (0.5 + (0.5 * n.vel) / 127);
    ctx.fillStyle = sounding ? c.mark : dim ? c.ink2 : c.ink;
    ctx.fillRect(nx, y(row) + 0.5, nw, noteH);
    if (sounding) {
      ctx.strokeStyle = c.markInk;
      ctx.lineWidth = 1;
      ctx.strokeRect(nx + 0.5, y(row) + 1, nw - 1, noteH - 1);
    }
  }
  ctx.globalAlpha = 1;

  if (at !== null) {
    const px = x(at);
    if (px >= gutter && px <= w) {
      ctx.fillStyle = c.ink;
      ctx.fillRect(Math.round(px), 0, 1.5, h);
    }
  }

  // The gutter last, over anything scrolled under it: key names on each C, or drum names.
  ctx.fillStyle = c.card;
  ctx.fillRect(0, 0, gutter, h);
  ctx.fillStyle = c.ink;
  ctx.fillRect(gutter - 1.5, ruler, 1.5, h - ruler);
  ctx.textBaseline = 'middle';
  rows.keys.forEach((k, i) => {
    const cy = y(i) + rowH / 2;
    if (r.drums) {
      ctx.font = `12px ${SANS}`;
      ctx.fillStyle = c.ink;
      const name = drumName(k) ?? noteName(k, middleC);
      let text = name;
      while (text.length > 3 && ctx.measureText(text).width > gutter - 12) text = text.slice(0, -2) + '…';
      ctx.fillText(text, 6, cy);
    } else if (k % 12 === 0 || rows.keys.length <= 14) {
      ctx.font = `${k % 12 === 0 ? 600 : 400} 10px ${MONO}`;
      ctx.fillStyle = k % 12 === 0 ? c.ink : c.ink2;
      ctx.fillText(noteName(k, middleC), 6, cy);
    }
  });
}
