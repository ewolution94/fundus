// F-204 Change the frame rate's arithmetic: which rates a video can be given, what the result
// becomes (its length, its frames, about its size), and the sound stretched with the picture where
// every frame is kept. Plain TypeScript with erasable types and no DOM.
//
// Two ways to change a rate, and they are not the same thing:
// - 'length': the clip stays as long as it was, so frames go (60 → 30 keeps every other one). The
//   sound is untouched and stays in sync.
// - 'frames': every frame stays and the clip runs slower (60 → 30: half speed) or faster (30 → 60).
//   The sound is stretched with it, as a tape played slower: deeper, and still in sync.
// Neither way invents a frame, which is why 'length' is offered downwards only (the user, 2026-12-14).

import { formatNumber, type DecimalMark } from '../../lib/numbers.ts';

/** The rates offered as buttons, beside Half and Double, which read off the video's own. */
export const RATES = [24, 25, 30, 50, 60] as const;

/** What stays: the length, or every frame. */
export type Mode = 'length' | 'frames';

/** A button: one of the rates, or one read off the video's own rate. */
export type Choice = 'half' | '24' | '25' | '30' | '50' | '60' | 'double';

/** The buttons, in their order. */
export const CHOICES: Choice[] = ['half', ...RATES.map((n) => String(n) as Choice), 'double'];

/** The fastest result offered: past this no phone plays it back as filmed. */
export const MAX_FPS = 240;
/** The slowest: below this it's a slideshow, and Video to GIF is the better tool. */
export const MIN_FPS = 1;

/** The bitrate the picture is encoded at stays inside these. */
export const MIN_BPS = 300_000;
export const MAX_BPS = 40e6;
/** What a video with no bitrate of its own (a WebM without an index) is taken to have. */
export const FALLBACK_BPS = 2_500_000;
/** What the sound takes, for the size said before the work. */
export const SOUND_BPS = 128_000;
/** What the container around the frames adds, about. */
export const CONTAINER = 1.03;

/** On a hundredth: 59.94, 29.97, 12.5 — never 29.969999999. */
export const round2 = (n: number) => Math.round(n * 100) / 100;

/** The rate a button means for a video at `fps`. */
export function rateOf(choice: Choice, fps: number): number {
  if (choice === 'half') return round2(fps / 2);
  if (choice === 'double') return round2(fps * 2);
  return Number(choice);
}

/**
 * Whether a button can be had for this video. In 'length' only below the rate it has: going up
 * would have to invent frames, which this tool never does. In 'frames' anything but the rate it
 * has already (which would change nothing). Half and Double stand down where a rate button
 * already means the same thing.
 */
export function allowed(choice: Choice, fps: number, mode: Mode): boolean {
  const to = rateOf(choice, fps);
  if (!Number.isFinite(to) || to < MIN_FPS || to > MAX_FPS) return false;
  // Half of 60 is 30, which has a button of its own: never two buttons for the one rate.
  if ((choice === 'half' || choice === 'double') && RATES.some((r) => Math.abs(r - to) < 0.01)) return false;
  return mode === 'length' ? to < fps - 0.01 : Math.abs(to - fps) > 0.01;
}

/** The first button that can be had, for a video that comes in under one that can't. */
export function firstAllowed(fps: number, mode: Mode, wish: Choice): Choice | null {
  if (allowed(wish, fps, mode)) return wish;
  // The nearest rate under the video's own, then the rest: 60 fps lands on 30, 50 on 25.
  const order: Choice[] = mode === 'length' ? ['half', '30', '25', '24', '50', '60'] : ['half', '30', '24', '25', '50', '60', 'double'];
  return order.find((c) => allowed(c, fps, mode)) ?? null;
}

/** The video a plan is made for. */
export interface Source {
  /** Frames a second now. */
  fps: number;
  /** Seconds. */
  duration: number;
  /** The picture's bits a second (0 when it can't be told). */
  bps: number;
  /** It has sound, and the sound is kept. */
  sound: boolean;
}

export interface Plan {
  mode: Mode;
  /** The rate it has, and the one it gets. */
  from: number;
  to: number;
  /** How much longer the result runs: 1 in 'length', 2 for 60 → 30 keeping every frame. */
  stretch: number;
  /** The result's length in seconds. */
  duration: number;
  /** The frames it holds, and the ones it had. */
  frames: number;
  fromFrames: number;
  /** What the picture is encoded at. */
  bps: number;
  /** About how big it comes out. */
  bytes: number;
}

/**
 * What the picture is encoded at. Keeping every frame, each one holds just what it held, so the
 * bitrate follows the rate exactly (half the frames a second over twice the time: half the rate).
 * Dropping frames, each frame left costs a little more than its share — its neighbours are further
 * away, so less of it can be told from them — so the rate falls by less than the frames do.
 */
export function bpsFor(bps: number, from: number, to: number, mode: Mode): number {
  const base = bps > 0 ? bps : FALLBACK_BPS;
  const k = to / Math.max(0.01, from);
  return Math.round(Math.min(MAX_BPS, Math.max(MIN_BPS, base * (mode === 'frames' ? k : Math.pow(k, 0.75)))));
}

/** Everything one change needs, and what to say about it before the work starts. */
export function plan(src: Source, mode: Mode, to: number): Plan {
  const from = src.fps;
  const fromFrames = Math.max(1, Math.round(src.duration * from));
  const stretch = mode === 'frames' ? from / Math.max(0.01, to) : 1;
  const duration = src.duration * stretch;
  const frames = mode === 'frames' ? fromFrames : Math.max(1, Math.round(duration * to));
  const bps = bpsFor(src.bps, from, to, mode);
  const bytes = Math.round((((bps + (src.sound ? SOUND_BPS : 0)) * duration) / 8) * CONTAINER);
  return { mode, from, to, stretch, duration, frames, fromFrames, bps, bytes };
}

/** "60", "29.97", "12.5": a rate as people write it. */
export const formatFps = (fps: number, mark: DecimalMark) => formatNumber(round2(fps), mark, { max: 2 });

/** What the saved file is called after the rate: "30fps", "12-5fps" (no dot in a name). */
export const fpsSuffix = (fps: number) => `${String(round2(fps)).replace('.', '-')}fps`;

// ── The sound, stretched ────────────────────────────────────────────────────────────────

/** A piece of stretched sound: planar f32 (channel after channel), and where it starts. */
export interface Stretched {
  data: Float32Array;
  /** Frames per channel. */
  frames: number;
  /** Seconds. */
  timestamp: number;
}

/**
 * The sound played at another speed, chunk by chunk, as a tape is: `k` times as long and that much
 * deeper (k > 1), or shorter and higher (k < 1). Reading between the frames it has, it carries the
 * last frames of each chunk over, so the pieces join without a click; speeding up, each frame out
 * is the average over the frames it covers, so what no longer fits in the result doesn't come back
 * as a whistle.
 *
 * `push` takes one chunk as planar channels and gives back what it could make of it (null while a
 * chunk is too short to make a frame of).
 */
export function stretcher(k: number) {
  const step = 1 / k;
  // As many frames of the chunk before as a frame out can reach back over.
  const hist = Math.max(1, Math.ceil(step) + 1);
  /** The absolute frame the next frame out reads at, and where the next chunk starts. */
  let read = 0;
  let base = 0;
  let made = 0;
  let start: number | null = null;
  let tail: Float32Array[] | null = null;

  return {
    /** Frames made so far, over every chunk. */
    get frames() {
      return made;
    },
    push(planes: Float32Array[], rate: number, timestamp: number): Stretched | null {
      const channels = planes.length;
      const n = channels ? planes[0].length : 0;
      if (!channels || !n) return null;
      if (start === null) start = timestamp * k;
      const at = (c: number, i: number): number => {
        if (i >= base + n) return planes[c][n - 1];
        if (i >= base) return planes[c][i - base];
        const back = base - i;
        if (tail && back <= hist) return tail[c][hist - back];
        return tail ? tail[c][0] : planes[c][0];
      };
      const cap = Math.ceil(n * k) + 2;
      const out = Array.from({ length: channels }, () => new Float32Array(cap));
      let count = 0;
      while (count < cap) {
        // A frame out needs the frames it reads: the rest waits for the next chunk.
        if (step <= 1 ? Math.floor(read) + 1 > base + n - 1 : read + step > base + n) break;
        for (let c = 0; c < channels; c++) {
          if (step <= 1) {
            const i = Math.floor(read);
            const f = read - i;
            out[c][count] = at(c, i) * (1 - f) + at(c, i + 1) * f;
          } else {
            let sum = 0;
            let m = 0;
            for (let i = Math.floor(read); i < read + step; i++, m++) sum += at(c, i);
            out[c][count] = m ? sum / m : at(c, Math.floor(read));
          }
        }
        count++;
        read += step;
      }
      // The chunk's last frames stay behind for the next one to read back over.
      const kept = Array.from({ length: channels }, (_, c) => {
        const keep = new Float32Array(hist);
        for (let j = 0; j < hist; j++) keep[j] = at(c, base + n - hist + j);
        return keep;
      });
      tail = kept;
      base += n;
      if (!count) return null;
      const data = new Float32Array(channels * count);
      for (let c = 0; c < channels; c++) data.set(out[c].subarray(0, count), c * count);
      const piece = { data, frames: count, timestamp: start + made / rate };
      made += count;
      return piece;
    },
  };
}
