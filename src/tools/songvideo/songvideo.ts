// F-309 Song to video's arithmetic: the shapes and their sizes, where the picture, the words, the
// bars and the record go in one, how the picture moves, and what the file will weigh. Everything is
// measured in the video's own pixels at 1080 and scales with it, so the preview is the video. Plain
// TypeScript with erasable types and no DOM, so the tests run it as it is.

export const SHAPES = ['wide', 'square', 'portrait', 'story'] as const;
export type Shape = (typeof SHAPES)[number];
/** Width and height at full size. */
export const SIZES: Record<Shape, [number, number]> = { wide: [1920, 1080], square: [1080, 1080], portrait: [1080, 1350], story: [1080, 1920] };
export const QUALITIES = [720, 1080] as const;
export type Lines = (typeof QUALITIES)[number];

/** How the picture sits: filling the frame, whole on a ground, or as a record's label. */
export type Fit = 'fill' | 'whole' | 'record';
/** What's behind it when it doesn't fill the frame. */
export type Ground = 'blur' | 'colour';
/** What moves with the song. */
export type Moves = 'none' | 'zoom' | 'bars' | 'wave';

/** The video's size, both sides even (H.264 needs that). */
export function sizeOf(shape: Shape, lines: Lines): { width: number; height: number } {
  const k = lines / 1080;
  const even = (n: number) => Math.round((n * k) / 2) * 2;
  return { width: even(SIZES[shape][0]), height: even(SIZES[shape][1]) };
}

/** Thirty frames a second where something moves; a still picture needs far fewer. */
export const fpsOf = (moves: boolean) => (moves ? 30 : 10);
export const frameCount = (seconds: number, fps: number) => Math.max(1, Math.ceil(seconds * fps - 1e-6));

export const SOUND_BPS = 256_000;

/** The picture's bits a second: little for a still one, about 4 Mb/s at 1080p for one that moves. */
export function videoBps(width: number, height: number, moves: boolean): number {
  const px = width * height;
  return Math.round(moves ? Math.max(1_200_000, px * 2.2) : Math.max(500_000, px * 0.6));
}

export const videoBytes = (seconds: number, bps: number) => Math.round((seconds * (bps + SOUND_BPS)) / 8);

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Where everything goes. `u` is a pixel at 1080. */
export interface Layout {
  u: number;
  margin: number;
  /** The room for the bars or the waveform; null without. */
  moving: Box | null;
  /** The words: the box they're set in, their sizes, and whether they stand in the middle. */
  text: { x: number; w: number; middle: boolean; title: { y: number; size: number } | null; artist: { y: number; size: number } | null };
  /** The room left for the whole picture or the record. */
  picture: Box;
}

export function layout(width: number, height: number, fit: Fit, moves: Moves, has: { title: boolean; artist: boolean }): Layout {
  const u = Math.min(width, height) / 1080;
  const margin = 72 * u;
  // An upright video's bottom belongs to the app that shows it (its buttons and captions).
  const tall = height / width > 1.5;
  let y = height - (tall ? 300 * u : margin);
  let moving: Box | null = null;
  if (moves === 'bars' || moves === 'wave') {
    const h = (tall ? 170 : 120) * u;
    moving = { x: margin, y: y - h, w: width - margin * 2, h };
    y -= h + 34 * u;
  }
  const middle = fit !== 'fill';
  let artist: Layout['text']['artist'] = null;
  let title: Layout['text']['title'] = null;
  if (has.artist) {
    artist = { y, size: 38 * u };
    y -= 38 * u + 20 * u;
  }
  if (has.title) {
    title = { y, size: 64 * u };
    y -= 64 * u;
  }
  const top = tall ? 200 * u : margin;
  const bottom = has.title || has.artist ? y - 30 * u : moving ? y - 6 * u : y;
  return { u, margin, moving, text: { x: middle ? width / 2 : margin, w: width - margin * 2, middle, title, artist }, picture: { x: margin, y: top, w: width - margin * 2, h: Math.max(10, bottom - top) } };
}

/** Where the picture lies in the frame: its scale over just covering it, and the point of it that's
 *  in the middle (0–1 each way). */
export interface Place {
  zoom: number;
  x: number;
  y: number;
}
export const CENTRE: Place = { zoom: 1, x: 0.5, y: 0.5 };
export const ZOOM_MAX = 3;

/** The picture's box over a frame it covers, kept so no edge comes into the frame. */
export function cover(pw: number, ph: number, width: number, height: number, p: Place = CENTRE): Box {
  const k = Math.max(width / pw, height / ph) * p.zoom;
  const w = pw * k;
  const h = ph * k;
  return { x: Math.min(0, Math.max(width - w, width / 2 - p.x * w)), y: Math.min(0, Math.max(height - h, height / 2 - p.y * h)), w, h };
}

/** The place a drag of (dx, dy) frame pixels leaves it at. */
export function dragged(pw: number, ph: number, width: number, height: number, p: Place, dx: number, dy: number): Place {
  const b = cover(pw, ph, width, height, p);
  return settled(pw, ph, width, height, { ...p, x: (width / 2 - b.x - dx) / b.w, y: (height / 2 - b.y - dy) / b.h });
}

/** The same place, its middle kept to where the picture still covers the frame. */
export function settled(pw: number, ph: number, width: number, height: number, p: Place): Place {
  const b = cover(pw, ph, width, height, p);
  return { zoom: p.zoom, x: (width / 2 - b.x) / b.w, y: (height / 2 - b.y) / b.h };
}

/** The whole picture in a box, never blown up past three times its pixels, in the middle. */
export function contain(pw: number, ph: number, box: Box, u: number): Box {
  const k = Math.min(box.w / pw, box.h / ph, 3 * u);
  const w = pw * k;
  const h = ph * k;
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
}

/** A slow way in: 12 % closer by the end, eased at both ends. */
export function zoomAt(t: number, length: number): number {
  const x = Math.min(1, Math.max(0, t / Math.max(0.001, length)));
  return 1 + 0.12 * (0.5 - 0.5 * Math.cos(Math.PI * x));
}

/** The record's turn, in radians: 33⅓ a minute. */
export const turnAt = (t: number) => ((t * 100) / 180) * Math.PI * 2;

/** How bright a colour is (0–1, as the eye has it), to put black or white words on it. */
export function brightness(hex: string): number {
  const n = parseInt(hex.replace('#', ''), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** The words' colour on a ground: whichever of black and white stands out more. */
export const inkOn = (hex: string) => (brightness(hex) > 0.18 ? '#111111' : '#ffffff');

/** The song's peaks as `n` bars over the part kept, 0–1. */
export function waveOf(peaks: Float32Array, duration: number, span: { start: number; end: number }, n: number): Float32Array {
  const out = new Float32Array(n);
  const per = peaks.length / duration;
  let top = 0.0001;
  for (let i = 0; i < n; i++) {
    const a = Math.floor((span.start + ((span.end - span.start) * i) / n) * per);
    const b = Math.max(a + 1, Math.floor((span.start + ((span.end - span.start) * (i + 1)) / n) * per));
    // The mean of the peaks: a loud master's highest ones make a brick.
    let sum = 0;
    for (let k = a; k < b; k++) sum += peaks[k] ?? 0;
    out[i] = sum / (b - a);
    if (out[i] > top) top = out[i];
  }
  for (let i = 0; i < n; i++) out[i] /= top;
  return out;
}

/** The title and artist a song's name gives when its file has no tags: "Artist - Title.mp3". */
export function namesFrom(file: string): { title: string; artist: string } {
  const base = file.replace(/\.[^./\\]+$/, '').replace(/_/g, ' ').trim();
  const m = /^(.+?)\s+[-–—]\s+(.+)$/.exec(base);
  return m ? { artist: m[1].replace(/^\d{1,2}[. ]+(?=\S)/, ''), title: m[2] } : { artist: '', title: base };
}
