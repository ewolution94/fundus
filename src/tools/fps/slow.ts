// F-204 Slow motion's arithmetic: which speeds stay smooth for a video, where every frame lands once
// all of it or one moment runs slower, what the result becomes (its length, about its size), and the
// sound slowed with the picture. Plain TypeScript with erasable types and no DOM.
//
// No frame is ever invented (the user, 2026-12-14): each one is shown for longer. So how slow a video
// can go and still look smooth follows from how many frames a second it has, and nobody has to pick
// a rate (the user, 2026-12-26: "every frame" and the row of rates were cryptic).

import type { Span } from '../trim/trim.ts';

/** How many times slower. */
export const SPEEDS = [2, 4, 8] as const;
export type Speed = (typeof SPEEDS)[number];

/** Films show 24 pictures a second (23.976 on many files): under that, the eye sees them one by one. */
export const SMOOTH_FPS = 23.9;
/** More than this no player needs: what's still faster is thinned to it (240 fps at half speed is
 *  120, and around a moment the rest of such a video would stay at 240). */
export const MAX_FPS = 60;

/** The bitrate the picture is encoded at stays inside these. */
export const MIN_BPS = 300_000;
export const MAX_BPS = 40e6;
/** What a video with no bitrate of its own (a WebM without an index) is taken to have. */
export const FALLBACK_BPS = 2_500_000;
/** What the sound takes, for the size said before the work. */
export const SOUND_BPS = 128_000;
/** What the container around the frames adds, about. */
export const CONTAINER = 1.03;

/** Whether a video of `fps` still looks smooth, `k` times slower. */
export const smooth = (fps: number, k: number) => fps / k >= SMOOTH_FPS;

/** The slowest speed that still looks smooth, or null when none does (a 30 fps video). */
export const slowestSmooth = (fps: number): Speed | null => [...SPEEDS].reverse().find((k) => smooth(fps, k)) ?? null;

/** The speed a video opens with: the slowest smooth one, or half speed when it stutters anyway. */
export const openingSpeed = (fps: number): Speed => slowestSmooth(fps) ?? 2;

/** The moment offered first: the middle third of the video, 3 seconds at most, on its frames. */
export function firstMoment(duration: number, frame: number): Span {
  const length = Math.min(3, duration / 3);
  const on = (t: number) => Math.round(Math.round(t / frame) * frame * 1e4) / 1e4;
  return { start: on((duration - length) / 2), end: Math.min(duration, on((duration + length) / 2)) };
}

/** Half a millisecond: a frame on an edge belongs to the side it starts on, whatever the rounding. */
const EPS = 5e-4;

/** Whether the moment `t` of the video runs slower (`span` null: all of it does). */
export const slowAt = (t: number, span: Span | null) => !span || (t >= span.start - EPS && t < span.end - EPS);

/** Where the moment `t` of the video lands in the result. */
export function lands(t: number, k: number, span: Span | null): number {
  if (!span) return t * k;
  return t + (k - 1) * Math.max(0, Math.min(t, span.end) - span.start);
}

/** The video a plan is made for. */
export interface Source {
  /** Frames a second. */
  fps: number;
  /** Seconds. */
  duration: number;
  /** The picture's bits a second (0 when it can't be told). */
  bps: number;
  /** It has sound, and the sound is kept. */
  sound: boolean;
}

export interface Plan {
  k: Speed;
  /** The moment slowed down, or null for the whole video. */
  span: Span | null;
  fps: number;
  /** The result's length in seconds. */
  duration: number;
  /** What the picture is encoded at. */
  bps: number;
  /** About how big it comes out. */
  bytes: number;
}

/**
 * What the picture is encoded at. Each frame holds just what it held, so `k` times slower takes a
 * `k`th of the bits a second; around a moment the rest runs as before and takes what it took. Where
 * frames are thinned, each one left costs a little more than its share: its neighbours are further
 * away, so less of it can be told from them.
 */
export function bpsFor(bps: number, fps: number, k: number, whole: boolean): number {
  const base = bps > 0 ? bps : FALLBACK_BPS;
  const rate = whole ? fps / k : fps;
  const kept = Math.min(1, MAX_FPS / Math.max(0.01, rate));
  return Math.round(Math.min(MAX_BPS, Math.max(MIN_BPS, (whole ? base / k : base) * Math.pow(kept, 0.75))));
}

/** Everything one slow motion needs, and what to say about it before the work starts. */
export function plan(src: Source, k: Speed, span: Span | null): Plan {
  const duration = lands(src.duration, k, span);
  const bps = bpsFor(src.bps, src.fps, k, !span);
  const bytes = Math.round((((bps + (src.sound ? SOUND_BPS : 0)) * duration) / 8) * CONTAINER);
  return { k, span, fps: src.fps, duration, bps, bytes };
}

/**
 * Each frame's new time and how long it shows, in order; null for one that goes because the result
 * would be faster than MAX_FPS there (nowhere else is a frame left out).
 */
export function retimer({ k, span, fps }: Pick<Plan, 'k' | 'span' | 'fps'>) {
  // One over the limit is still that rate (60.02 from a phone's clock): nothing goes.
  const thins = (rate: number) => rate > MAX_FPS + 1;
  const slowThins = thins(fps / k);
  const restThins = thins(fps);
  let last = -Infinity;
  return (t: number, length: number): { t: number; length: number } | null => {
    const thin = slowAt(t, span) ? slowThins : restThins;
    const at = lands(t, k, span);
    // A tenth of a frame of slack, so 120 and 240 fps come out at exactly 60.
    if (thin && at - last < 0.9 / MAX_FPS) return null;
    last = at;
    const shown = lands(t + (length || 1 / Math.max(1, fps)), k, span) - at;
    return { t: at, length: thin ? Math.max(shown, 1 / MAX_FPS) : shown };
  };
}

/** What the saved file is called after the speed: "slow-4x". */
export const slowSuffix = (k: number) => `slow-${k}x`;

// ── The sound, slowed ───────────────────────────────────────────────────────────────────

/** A piece of slowed sound: planar f32 (channel after channel), and where it starts. */
export interface Slowed {
  data: Float32Array;
  /** Frames per channel. */
  frames: number;
  /** Seconds. */
  timestamp: number;
}

/**
 * The sound played slower, chunk by chunk, as a tape is: `k` times as long and that much deeper, all
 * of it or only inside `span`. It reads between the frames it has and carries each chunk's last frame
 * over, so the pieces join without a click, and so do the edges of the moment.
 *
 * `push` takes one chunk as planar channels and gives back what it could make of it (null while a
 * chunk is too short to make a frame of).
 */
export function slower(k: number, span: Span | null) {
  /** The frame the next one out reads at, and the chunk's first, counted from the sound's start. */
  let read = 0;
  let base = 0;
  let made = 0;
  let first: number | null = null;
  let tail: number[] = [];

  return {
    push(planes: Float32Array[], rate: number, timestamp: number): Slowed | null {
      const channels = planes.length;
      const n = channels ? planes[0].length : 0;
      if (!channels || !n) return null;
      first ??= timestamp;
      const from = span ? (span.start - first) * rate : -Infinity;
      const to = span ? (span.end - first) * rate : Infinity;
      const cap = Math.ceil((n + 1) * k) + 2;
      const out = Array.from({ length: channels }, () => new Float32Array(cap));
      const at = (c: number, i: number) => (i < base ? (tail[c] ?? planes[c][0]) : planes[c][i - base]);
      let count = 0;
      // A frame out needs the two it lies between: the rest waits for the next chunk.
      while (count < cap && Math.floor(read) + 1 <= base + n - 1) {
        const i = Math.floor(read);
        const f = read - i;
        for (let c = 0; c < channels; c++) out[c][count] = f ? at(c, i) * (1 - f) + at(c, i + 1) * f : at(c, i);
        count++;
        if (read >= from && read < to) {
          read += 1 / k;
          // Out of the moment: on the sound's own frames again.
          if (read >= to) read = Math.ceil(read);
        } else read += 1;
      }
      tail = planes.map((p) => p[n - 1]);
      base += n;
      if (!count) return null;
      const data = new Float32Array(channels * count);
      for (let c = 0; c < channels; c++) data.set(out[c].subarray(0, count), c * count);
      const piece = { data, frames: count, timestamp: lands(first, k, span) + made / rate };
      made += count;
      return piece;
    },
  };
}
