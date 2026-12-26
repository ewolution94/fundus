// F-202 Shrink a video's arithmetic: what a target size leaves a second for the picture once the
// sound has its share, the height that bitrate looks good at, the size it's made, and whether the
// target can be reached at all for that length. Plain TypeScript with erasable types and no DOM.

import { even } from '../trim/trim.ts';

/** The targets offered, in MB (decimal, as mail and upload forms count). */
export const TARGETS = [10, 25, 50, 100] as const;
/** The sound, when it's kept: AAC at 96 kb/s. */
export const SOUND_BPS = 96_000;
/** What the MP4 around the frames takes, about. */
export const CONTAINER = 0.93;
/** Below this the picture falls apart: the target can't be reached for that length. */
export const MIN_VIDEO_BPS = 150_000;
/** One more try, this much lower, when the first comes out over the target. */
export const RETRY = 0.88;
/** The heights the picture can be capped at (the short side, for an upright video too). */
export const HEIGHTS = [480, 720, 1080] as const;
export type Height = (typeof HEIGHTS)[number];

/** The frames a second the picture can be brought down to (F-204 had them as "The length" until
 *  2026-12-26): the clip stays as long as it is, and frames go. */
export const RATES = [60, 30, 25, 24] as const;
export type Rate = (typeof RATES)[number];

/** The rate asked for, where the video has more than that; null leaves it as it is. Never up: that
 *  would have to invent frames. */
export const rateFor = (asked: Rate | 'as', fps: number): Rate | null => (asked !== 'as' && asked < fps - 0.5 ? asked : null);

/** The picture's bitrate once frames go: by less than their share, since each one left lies further
 *  from its neighbours and less of it can be told from them. */
export const thinned = (bps: number, from: number, to: number | null) => (to ? Math.round(bps * Math.pow(to / Math.max(1, from), 0.75)) : bps);

export const mb = (n: number) => Math.round(n * 1e6);

export interface Budget {
  /** Bits a second for the picture. */
  video: number;
  /** For the sound (0 without). */
  audio: number;
}

/** What a target of `bytes` leaves a second for the picture once the sound has its share. */
export function budget(bytes: number, seconds: number, sound: boolean): Budget {
  const audio = sound ? SOUND_BPS : 0;
  const total = ((bytes * 8) / Math.max(0.1, seconds)) * CONTAINER;
  return { video: Math.floor(total - audio), audio };
}

/** The height a bitrate looks good at: up to 1 Mb/s 480p, up to 2.5 Mb/s 720p, else 1080p. */
export function heightFor(videoBps: number): Height {
  if (videoBps <= 1_000_000) return 480;
  if (videoBps <= 2_500_000) return 720;
  return 1080;
}

/** The size with its short side at most `cap`, the shape kept, both sides even (H.264 asks it);
 *  never larger than it was. */
export function fitHeight(width: number, height: number, cap: number): { width: number; height: number } {
  const short = Math.min(width, height);
  if (short <= cap) return { width: even(width), height: even(height) };
  const k = cap / short;
  return width <= height ? { width: even(cap), height: even(height * k) } : { width: even(width * k), height: even(cap) };
}

/** The smallest target that still leaves the picture its least, in bytes. */
export function leastBytes(seconds: number, sound: boolean): number {
  const bps = (MIN_VIDEO_BPS + (sound ? SOUND_BPS : 0)) / CONTAINER;
  return Math.ceil((bps * seconds) / 8);
}

/**
 * A smaller frame for a second try when the encoder wouldn't go down to the bitrate asked (`ratio`
 * is the target over what came out). Both sides by that ratio and 8 % more: an encoder's floor
 * follows the sides more than the pixels (Safari's: 470 kb/s at 854 × 480, 350 at 640 × 360).
 */
export function smaller(width: number, height: number, ratio: number): { width: number; height: number } {
  const k = Math.min(1, Math.max(0.1, ratio)) * 0.92;
  return { width: even(width * k), height: even(height * k) };
}

export interface Plan {
  video: number;
  audio: number;
  width: number;
  height: number;
  /** The short side it's capped at: picked from the bitrate, or the one asked for. */
  cap: number;
  /** The target is out of reach for this length. */
  tooSmall: boolean;
}

/**
 * Everything one shrink needs: the bitrates, and the size the picture is made (capped by the
 * bitrate unless `asked` names a height; never above the picture's own bitrate, which would only
 * spend bytes). 'same' keeps the size: a video under its target already, given fewer frames.
 */
export function plan(targetBytes: number, seconds: number, sound: boolean, size: { width: number; height: number; bps: number }, asked: Height | 'auto' | 'same' = 'auto'): Plan {
  const b = budget(targetBytes, seconds, sound);
  const video = size.bps > 0 ? Math.min(b.video, Math.round(size.bps)) : b.video;
  const cap = asked === 'auto' ? heightFor(video) : asked === 'same' ? Math.min(size.width, size.height) : asked;
  const fitted = fitHeight(size.width, size.height, cap);
  return { video, audio: b.audio, ...fitted, cap, tooSmall: b.video < MIN_VIDEO_BPS };
}
