// F-201 Trim a video's arithmetic, which the Video shelf's other two tools share: times as m:ss.cc,
// the part kept and its edges (on the video's frames), the playhead and where Play stops, when a cut
// can copy the frames as they are (its start on a key frame, no frame reordered across an edge) and
// the nearest edges that can, which container comes out, and the names people give codecs.
// Plain TypeScript with erasable types and no DOM, so the tests run it as it is.

import type { DecimalMark } from '../../lib/numbers.ts';
import { formatNumber } from '../../lib/numbers.ts';

// ── Times ───────────────────────────────────────────────────────────────────────────────

/** "0:03.40", "12:05.08", "1:02:03.00": minutes, seconds and hundredths (a frame is 0.03–0.04 s). */
export function formatTime(seconds: number, mark: DecimalMark = 'point'): string {
  const cs = Math.max(0, Math.round((Number.isFinite(seconds) ? seconds : 0) * 100));
  const h = Math.floor(cs / 360000);
  const m = Math.floor((cs % 360000) / 6000);
  const s = Math.floor((cs % 6000) / 100);
  const frac = String(cs % 100).padStart(2, '0');
  const sep = mark === 'comma' ? ',' : '.';
  const ss = `${String(s).padStart(2, '0')}${sep}${frac}`;
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** A length as people read it: "4.5 s" under a minute, "2:05" above, "1:02:03" past an hour. */
export function formatLength(seconds: number, mark: DecimalMark = 'point'): string {
  if (seconds < 59.95) return `${formatNumber(Math.round(seconds * 10) / 10, mark, { min: 1, max: 1 })} s`;
  const whole = Math.round(seconds);
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = String(whole % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/** Seconds from what someone typed: "1:05.32", "1:05,3", "65.3", "0:05", "1:02:03"; NaN otherwise. */
export function parseTime(text: string): number {
  const s = text.trim().replace(',', '.');
  let match = /^(\d*\.?\d+)$/.exec(s);
  if (match) return Number(match[1]);
  match = /^(\d+):(\d{1,2}(?:\.\d+)?)$/.exec(s);
  if (match && Number(match[2]) < 60) return Number(match[1]) * 60 + Number(match[2]);
  match = /^(\d+):(\d{1,2}):(\d{1,2}(?:\.\d+)?)$/.exec(s);
  if (match && Number(match[2]) < 60 && Number(match[3]) < 60) return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
  return NaN;
}

// ── The part kept ───────────────────────────────────────────────────────────────────────

/** A part of the video, in seconds. */
export interface Span {
  start: number;
  end: number;
}

/** The arrow keys move an edge or the playhead a frame; with Shift, and Page Up and Down, a second. */
export const BIG_STEP = 1;
/** The shortest part kept. */
export const MIN_SPAN = 0.1;

export const whole = (duration: number): Span => ({ start: 0, end: duration });

/** On a hundredth, or on the frame grid when there is one (`frame` seconds a frame). */
export function snap(t: number, frame = 0): number {
  if (frame > 0) return Math.round(Math.round(t / frame) * frame * 1e4) / 1e4;
  return Math.round(t * 100) / 100;
}

export interface EdgeLimits {
  /** Seconds a frame, to put the edge on a frame; 0 for hundredths. */
  frame?: number;
  /** The longest part kept (Video to GIF: 30 s). */
  max?: number;
  min?: number;
}

/**
 * Moves one edge to `to` seconds, on the grid, never closer to the other than `min`, never further
 * than `max` (the edge stops there), never outside the video. The end may sit on the very end.
 */
export function setEdge(span: Span, edge: 'start' | 'end', to: number, duration: number, { frame = 0, max = Infinity, min = MIN_SPAN }: EdgeLimits = {}): Span {
  if (!Number.isFinite(to)) return span;
  const least = Math.min(min, duration);
  if (edge === 'start') {
    let start = Math.max(0, snap(to, frame));
    start = Math.min(start, span.end - least);
    if (span.end - start > max) start = span.end - max;
    return { start: Math.max(0, start), end: span.end };
  }
  let end = to >= duration - Math.max(frame, 0.01) / 2 ? duration : Math.min(duration, snap(to, frame));
  end = Math.max(end, span.start + least);
  if (end - span.start > max) end = span.start + max;
  return { start: span.start, end: Math.min(duration, end) };
}

/** The edge `by` frames on from where it is: Shift and an arrow key. Between two frames, the first
 *  step goes to the next one that way (from 0.50 at 25 a second, on to 0.52 or back to 0.48). */
export function frameStep(t: number, by: number, frame: number): number {
  const at = t / frame;
  const from = by > 0 ? Math.floor(at + 1e-6) : Math.ceil(at - 1e-6);
  return (from + by) * frame;
}

/** Is anything cut off? */
export const isTrimmed = (span: Span, duration: number) => span.start > 0.001 || span.end < duration - 0.001;

/** The span as part of a job's key: a result for another cut is never offered. */
export const spanKey = (span: Span) => `${span.start.toFixed(3)}-${span.end.toFixed(3)}`;

/** The first part kept when a video comes in: all of it, or its first `seconds` (a GIF's first 5). */
export const opening = (duration: number, seconds = Infinity): Span => ({ start: 0, end: Math.min(duration, seconds) });

// ── The playhead ────────────────────────────────────────────────────────────────────────

/** Float noise on a time that sits on a frame or a key frame. */
const EPS = 1e-4;

/** The start of the frame shown at `t`, on the grid of `frame` seconds a frame. */
export function frameAt(t: number, frame: number): number {
  return Math.max(0, r4(Math.floor(t / frame + 1e-3) * frame));
}

/** On a tenth of a millisecond: what's left of float noise after adding and taking away. */
const r4 = (t: number) => Math.round(t * 1e4) / 1e4;

/** The last frame's start: as far as the playhead goes. */
export const lastFrame = (duration: number, frame: number) => frameAt(Math.max(0, duration - frame / 2), frame);

/** The playhead on a frame, inside the video. */
export const headAt = (t: number, duration: number, frame: number) => Math.min(lastFrame(duration, frame), frameAt(Math.max(0, t), frame));

/**
 * Where Play stops, from the playhead: at the end edge when it starts inside the part kept (before
 * its last frame); anywhere else it plays on (null).
 */
export function playUntil(span: Span, head: number, frame: number): number | null {
  return head >= span.start - EPS && head < span.end - frame - EPS ? span.end : null;
}

/**
 * The start put at the frame the playhead shows. Past the end (or further from it than `max`), the
 * end comes along, keeping the part's length where the video and `max` let it.
 */
export function startAt(span: Span, head: number, duration: number, { frame = 0, max = Infinity, min = MIN_SPAN }: EdgeLimits = {}): Span {
  const least = Math.min(min, duration);
  let start = Math.max(0, snap(head, frame));
  let end = span.end;
  if (end - start < least - EPS) end = Math.min(duration, start + Math.max(span.end - span.start, least));
  if (end - start > max + EPS) end = start + max;
  if (end - start < least - EPS) start = Math.max(0, end - least);
  return { start: r4(start), end: r4(end) };
}

/** The end put after the frame the playhead shows (that frame is the last one kept). Before the
 *  start (or further from it than `max`), the start comes along. */
export function endAt(span: Span, head: number, duration: number, { frame = 0, max = Infinity, min = MIN_SPAN }: EdgeLimits = {}): Span {
  const least = Math.min(min, duration);
  const after = frame > 0 ? snap(head + frame, frame) : head;
  let end = after >= duration - Math.max(frame, 0.01) / 2 ? duration : Math.min(duration, after);
  let start = span.start;
  if (end - start < least - EPS) start = Math.max(0, end - Math.max(span.end - span.start, least));
  if (end - start > max + EPS) start = end - max;
  if (end - start < least - EPS) end = Math.min(duration, start + least);
  return { start: r4(start), end: r4(end) };
}

// ── Copying instead of encoding ─────────────────────────────────────────────────────────

/** The last key frame at or before `t`. `keys` are the key frames' times, in order. */
export function keyBefore(keys: number[], t: number): number {
  let best = keys.length ? Math.min(keys[0], t) : 0;
  for (const k of keys) {
    if (k <= t + 1e-6) best = k;
    else break;
  }
  return Math.max(0, best);
}

/** The key frames either side of `t`, the nearer first (a tie goes to the earlier one, which keeps
 *  what was chosen); one sitting on `t` is the only one. */
export function keysNear(keys: number[], t: number): number[] {
  if (!keys.length) return [0];
  const before = keyBefore(keys, t);
  const after = keys.find((k) => k > t + 1e-6);
  if (Math.abs(before - t) <= 1e-6 || after === undefined) return [before];
  return Math.abs(after - t) < Math.abs(before - t) - 1e-6 ? [after, before] : [before, after];
}

/**
 * Whether a copy can begin or end at `t` without taking a frame from the other side: every packet
 * shown before `t` comes, in the order they're decoded, before every packet shown from `t` on (a
 * B-frame shown before `t` may need one shown after it, decoded earlier). `coded`: the packets' times
 * in decode order, a run that starts on a key frame before `t` and goes on well past it.
 */
export function cleanAt(coded: number[], t: number): boolean {
  let past = false;
  for (const at of coded) {
    const before = at < t - EPS;
    if (before && past) return false;
    if (!before) past = true;
  }
  return true;
}

/**
 * The nearest time to `t`, within `reach` seconds, where a copy can end cleanly: a frame's start
 * (the cut keeps the frames before it) or the very end. A tie goes to the later one, which keeps
 * what was chosen.
 */
export function cleanNear(coded: number[], t: number, reach: number, duration: number): number | null {
  if (t >= duration - EPS) return duration;
  // Distances on a tenth of a millisecond, so float noise doesn't break a tie.
  const far = (x: number) => Math.round(Math.abs(x - t) * 1e4);
  const times = [...new Set([...coded, duration])].filter((x) => Math.abs(x - t) <= reach + EPS && x > 0).sort((a, b) => far(a) - far(b) || b - a);
  for (const x of times) if (x >= duration - EPS || cleanAt(coded, x)) return Math.min(x, duration);
  return null;
}

/** How a part is saved: copied as it is (a moment), or the picture encoded again from its first frame. */
export interface CutPlan {
  /** What the file holds; when copying, its start is the key frame's own time. */
  span: Span;
  copies: boolean;
  /** The nearest part that would copy, when this one doesn't (null when none is near). */
  snap: Span | null;
  /** Which of its edges the snap moves. */
  moves: { start: boolean; end: boolean };
}

export interface Packets {
  /** The key frames' times, in order. */
  keys: number[];
  /** Packet times in decode order around the start (from the key frame before it to past the one
   *  after) and around the end (from the key frame before it to well past it). */
  start: number[];
  end: number[];
}

/**
 * Copy when the start sits on a key frame (within half a frame) and neither edge has a frame
 * reordered across it; otherwise encode, and offer the nearest part that would copy: the start on
 * the nearest key frame that leaves a part, the end on the nearest clean frame.
 */
export function planCut(span: Span, p: Packets, duration: number, frame: number, min = MIN_SPAN): CutPlan {
  const near = keysNear(p.keys, span.start);
  const key = near[0];
  const onKey = Math.abs(key - span.start) <= frame / 2 + EPS && cleanAt(p.start, key);
  const endClean = span.end >= duration - EPS || cleanAt(p.end, span.end);
  const real = { start: onKey ? key : span.start, end: span.end };
  if (onKey && endClean) return { span: real, copies: true, snap: null, moves: { start: false, end: false } };
  const end = endClean ? span.end : cleanNear(p.end, span.end, Math.max(0.5, frame * 16), duration);
  const start = onKey ? key : near.find((k) => k < (end ?? span.end) - min + EPS && cleanAt(p.start, k));
  const snap = end !== null && start !== undefined && end - start >= min - EPS ? { start, end } : null;
  return { span: real, copies: false, snap, moves: { start: !onKey, end: !endClean } };
}

/** MP4 for MP4 and MOV (and anything else), WebM for WebM and Matroska. */
export type Container = 'mp4' | 'webm';
export function containerFor(formatName: string, fileName = ''): Container {
  if (/webm|matroska|mkv/i.test(formatName)) return 'webm';
  if (!formatName && /\.(webm|mkv)$/i.test(fileName)) return 'webm';
  return 'mp4';
}

export const MIME: Record<Container, string> = { mp4: 'video/mp4', webm: 'video/webm' };

// ── Names ───────────────────────────────────────────────────────────────────────────────

const CODECS: Record<string, string> = {
  avc: 'H.264', hevc: 'HEVC', vp9: 'VP9', vp8: 'VP8', av1: 'AV1', prores: 'ProRes',
  aac: 'AAC', opus: 'Opus', mp3: 'MP3', vorbis: 'Vorbis', flac: 'FLAC', ac3: 'AC-3', eac3: 'E-AC-3',
  dts: 'DTS', truehd: 'TrueHD', ulaw: 'µ-law', alaw: 'A-law',
};

/** A codec as people name it ("H.264", "AAC"); PCM for every flavour of it. */
export function codecName(codec: string | null | undefined): string {
  if (!codec) return '';
  if (codec.startsWith('pcm')) return 'PCM';
  return CODECS[codec] ?? codec.toUpperCase();
}

/** The container as people name it, from Mediabunny's format name and the file's ending. */
export function containerName(formatName: string, fileName = ''): string {
  if (/quicktime/i.test(formatName)) return 'MOV';
  if (/webm/i.test(formatName)) return 'WebM';
  if (/matroska/i.test(formatName)) return 'MKV';
  if (/mp4/i.test(formatName)) return /\.m4v$/i.test(fileName) ? 'M4V' : 'MP4';
  const ext = /\.([a-z0-9]+)$/i.exec(fileName)?.[1];
  return ext ? ext.toUpperCase() : formatName;
}

/** "1.9 Mb/s", "640 kb/s". */
export function formatRate(bps: number, mark: DecimalMark): string {
  if (bps >= 1e6) return `${formatNumber(bps / 1e6, mark, { max: 1 })} Mb/s`;
  return `${formatNumber(Math.round(bps / 1000), mark)} kb/s`;
}

/** Even, as H.264 asks of both sides; at least 2. */
export const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
