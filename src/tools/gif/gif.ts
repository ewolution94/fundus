// F-203 Video to GIF's arithmetic: which moments become frames (at the rate and speed chosen), how
// long each frame shows (a GIF counts in hundredths), the frame's size and crop, and about how big
// the result will be. Plain TypeScript with erasable types and no DOM.

import { even, type Span } from '../trim/trim.ts';

/** The longest stretch made into a GIF. */
export const GIF_MAX = 30;
/** What a GIF starts as: the first five seconds. */
export const GIF_OPENING = 5;
export const RATES = [10, 15, 20] as const;
export const WIDTHS = [320, 480, 640] as const;
export const SPEEDS = [0.5, 1, 1.5, 2] as const;
export type Rate = (typeof RATES)[number];
export type Speed = (typeof SPEEDS)[number];
export type Crop = 'none' | 'square';
export type GifFormat = 'gif' | 'mp4';

/** The source times a stretch's frames are taken at: `fps` a second of the result, `speed` times
 *  as fast, so 2× takes every other moment. At least one. */
export function frameTimes(span: Span, fps: number, speed: number): number[] {
  const step = speed / fps;
  const n = Math.max(1, Math.floor((span.end - span.start) / step + 1e-6));
  return Array.from({ length: n }, (_, i) => Math.round((span.start + i * step) * 1e6) / 1e6);
}

/** How long the result plays. */
export const playLength = (span: Span, speed: number) => (span.end - span.start) / speed;

/**
 * Each frame's delay in milliseconds, as a GIF holds them (hundredths of a second): 15 a second is
 * 70, 60, 70 … so that every second of frames lasts a second.
 */
export function delays(n: number, fps: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < n; i++) out.push((Math.round(((i + 1) * 100) / fps) - Math.round((i * 100) / fps)) * 10);
  return out;
}

/** The result's frame and the part of the picture it takes (a centred square when cropped). The
 *  width is the one asked for, or the picture's own when that's smaller; both sides even. */
export function gifFrame(srcW: number, srcH: number, width: number, crop: Crop) {
  const side = Math.min(srcW, srcH);
  const box = crop === 'square' ? { left: Math.floor((srcW - side) / 2), top: Math.floor((srcH - side) / 2), width: side, height: side } : null;
  const w0 = box ? box.width : srcW;
  const h0 = box ? box.height : srcH;
  const outW = even(Math.min(width, w0));
  const outH = even((outW * h0) / w0);
  return { width: outW, height: outH, crop: box };
}

/** The widths offered for a picture `srcW` wide: those it reaches, and its own when it's smaller
 *  than the biggest. */
export function widthsFor(srcW: number): number[] {
  const list: number[] = WIDTHS.filter((w) => w <= srcW);
  if (srcW < WIDTHS[WIDTHS.length - 1] && !list.includes(even(srcW))) list.push(even(srcW));
  return list;
}

/** A looping MP4's bitrate: 0.2 bits a pixel a frame, at least 300 kb/s. */
export const loopBitrate = (w: number, h: number, fps: number) => Math.max(300_000, Math.round(w * h * fps * 0.2));

/** About how big the result will be, before making it: a GIF of video takes about half a byte a
 *  pixel a frame, plus its palette; a looping MP4 its bitrate. */
export function estimate(format: GifFormat, w: number, h: number, frames: number, fps: number): number {
  if (format === 'mp4') return Math.round((loopBitrate(w, h, fps) * frames) / fps / 8) + 2000;
  return Math.round(frames * (w * h * 0.5 + 800)) + 800;
}
