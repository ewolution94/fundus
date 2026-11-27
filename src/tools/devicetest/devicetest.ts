// The logic of Test a used device, with no DOM. Plain TypeScript with erasable types, tested as it is.

import { formatNumber, type DecimalMark } from '../../lib/numbers.ts';

export const CHECKS = ['screen', 'touch', 'keys', 'speakers', 'mic', 'cameras', 'vibration', 'motion'] as const;
export type CheckId = (typeof CHECKS)[number];
export type Status = 'todo' | 'ok' | 'problem' | 'skip';

/** The next check still to do after `from`, round the list; null when every one is marked. */
export function nextOpen(statuses: Record<CheckId, Status>, from: CheckId | null): CheckId | null {
  const start = from ? CHECKS.indexOf(from) + 1 : 0;
  for (let i = 0; i < CHECKS.length; i++) {
    const id = CHECKS[(start + i) % CHECKS.length];
    if (statuses[id] === 'todo') return id;
  }
  return null;
}

// ── The screen's fields ─────────────────────────────────────────────────────────────────────

export interface Field {
  id: 'white' | 'black' | 'red' | 'green' | 'blue' | 'grey' | 'gradient';
  /** A CSS background: pure colours, for finding dead and stuck pixels, and a ramp for banding. */
  paint: string;
}

/** The fields shown in turn. These are what's tested, not the page's look: pure sRGB primaries,
 *  white, black, 50 % grey and a black-to-white ramp. */
export const FIELDS: Field[] = [
  { id: 'white', paint: '#ffffff' },
  { id: 'black', paint: '#000000' },
  { id: 'red', paint: '#ff0000' },
  { id: 'green', paint: '#00ff00' },
  { id: 'blue', paint: '#0000ff' },
  { id: 'grey', paint: '#808080' },
  { id: 'gradient', paint: 'linear-gradient(90deg, #000000, #ffffff)' },
];

/** The field after a step forward (+1) or back (−1); past the last one is null (done). */
export function stepField(i: number, by: 1 | -1, count = FIELDS.length): number | null {
  const next = i + by;
  if (next >= count) return null;
  return Math.max(0, next);
}

// ── The touch grid ──────────────────────────────────────────────────────────────────────────

export interface Grid {
  cols: number;
  rows: number;
  /** One cell's size in CSS px. */
  cw: number;
  ch: number;
}

/** Cells of about `cell` px over the whole screen, a whole number each way. */
export function gridFor(width: number, height: number, cell = 44): Grid {
  const cols = Math.max(1, Math.round(width / cell));
  const rows = Math.max(1, Math.round(height / cell));
  return { cols, rows, cw: width / cols, ch: height / rows };
}

/** The cell under a point, or −1 off the grid. */
export function cellAt(g: Grid, x: number, y: number): number {
  const c = Math.floor(x / g.cw);
  const r = Math.floor(y / g.ch);
  if (c < 0 || r < 0 || c >= g.cols || r >= g.rows) return -1;
  return r * g.cols + c;
}

/** Every cell a straight stroke from one point to the next passes through (a quick finger skips). */
export function cellsAlong(g: Grid, x0: number, y0: number, x1: number, y1: number): number[] {
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (Math.min(g.cw, g.ch) / 3)));
  const out = new Set<number>();
  for (let i = 0; i <= steps; i++) {
    const c = cellAt(g, x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps);
    if (c >= 0) out.add(c);
  }
  return [...out];
}

/** The part of the grid touched, in whole percent (99 until the last cell). */
export function coverage(filled: number, total: number): number {
  if (!(total > 0)) return 0;
  const p = (filled / total) * 100;
  return filled >= total ? 100 : Math.min(99, Math.floor(p));
}

// ── The microphone's meter ──────────────────────────────────────────────────────────────────

/** The loudness of a block of samples (−1 … 1) as dBFS: 0 at full scale, −Infinity for silence. */
export function rmsDb(samples: ArrayLike<number>): number {
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  const rms = samples.length ? Math.sqrt(sum / samples.length) : 0;
  return rms > 0 ? 20 * Math.log10(rms) : -Infinity;
}

/** A level in dBFS as a meter's fill (0 … 1), from −60 dB up. */
export function meterOf(db: number, floor = -60): number {
  if (!Number.isFinite(db)) return 0;
  return Math.min(1, Math.max(0, (db - floor) / -floor));
}

// ── The summary ─────────────────────────────────────────────────────────────────────────────

export interface SummaryLine {
  name: string;
  /** The status in words ("OK", "Problem"). */
  status: string;
  /** What the check measured ("96 % of the grid"), if anything. */
  detail?: string;
  /** What the person wrote about a problem. */
  note?: string;
}

/** The checklist as plain text, the device's facts at the top: what Copy copies. */
export function summary(title: string, facts: [string, string][], lines: SummaryLine[]): string {
  const out = [title, ''];
  for (const [label, value] of facts) out.push(`${label}: ${value}`);
  out.push('');
  for (const l of lines) {
    let s = `${l.name}: ${l.status}`;
    if (l.detail) s += ` (${l.detail})`;
    const note = l.note?.replace(/\s+/g, ' ').trim();
    if (note) s += ` – ${note}`;
    out.push(s);
  }
  return out.join('\n');
}

/** A pixel ratio as people read it, with the setting's decimal mark: "3", "1.5", "2.63" ("2,63"). */
export function ratioText(r: number, mark: DecimalMark = 'point'): string {
  return formatNumber(Math.round(r * 100) / 100, mark, { max: 2 });
}
