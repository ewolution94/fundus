// F-701 Trim a video's arithmetic, which the Video shelf's other two tools share: times as m:ss.cc,
// the part kept and its edges (on tenths, or on frames), where a cut without re-encoding really
// starts (the key frame before), which container comes out, and the names people give codecs.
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

/** The arrow keys move an edge a tenth; with Shift a frame; Page Up and Down a second. */
export const STEP = 0.1;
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

// ── Fast cuts ───────────────────────────────────────────────────────────────────────────

/**
 * Where a cut that copies the frames as they are really starts: on the last key frame at or before
 * `t` (a frame in between can only be shown by decoding from there). `keys` are the key frames'
 * times, in order.
 */
export function keyBefore(keys: number[], t: number): number {
  let best = keys.length ? Math.min(keys[0], t) : 0;
  for (const k of keys) {
    if (k <= t + 1e-6) best = k;
    else break;
  }
  return Math.max(0, best);
}

export type Mode = 'fast' | 'exact';

/** What the saved file holds: a fast cut from the key frame before the start, an exact one from it. */
export function realSpan(span: Span, keys: number[], mode: Mode): Span {
  return mode === 'fast' ? { start: keyBefore(keys, span.start), end: span.end } : { ...span };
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
