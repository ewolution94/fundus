// Shrink a PDF's reading of the file: which pictures it can write again (and why not, for the rest),
// how big each is drawn on its page (from the page's drawing instructions), how many pixels that needs
// at a resolution, the pixels inside a Flate stream (PNG and TIFF predictors undone), and the steps
// tried for "to a size". Plain TypeScript with erasable types and no pdf-lib, tested as it is.

// ── What the tool offers ─────────────────────────────────────────────────────────────────────

export const DPIS = [300, 200, 150, 100, 72] as const;
export type Dpi = (typeof DPIS)[number];

export type Quality = 'high' | 'medium' | 'low';
/** The JPEG quality each step of "Quality" means, as the canvas takes it. */
export const QUALITY: Record<Quality, number> = { high: 0.85, medium: 0.72, low: 0.55 };

/** The sizes "To a size" offers, in bytes (decimal, like upload forms). */
export const TARGETS = [500_000, 1_000_000, 2_000_000, 5_000_000, 10_000_000] as const;

export interface Step {
  dpi: number;
  quality: number;
}

/** "To a size" tries these, sharpest first, until one fits. */
export const STEPS: Step[] = [
  { dpi: 300, quality: 0.85 },
  { dpi: 200, quality: 0.8 },
  { dpi: 150, quality: 0.75 },
  { dpi: 150, quality: 0.6 },
  { dpi: 120, quality: 0.6 },
  { dpi: 100, quality: 0.5 },
  { dpi: 72, quality: 0.5 },
  { dpi: 72, quality: 0.35 },
];

/** A picture smaller than this on both counts isn't worth a generation of JPEG. */
export const MIN_BYTES = 12_000;
export const MIN_SIDE = 48;

/** A new picture replaces the old one only when it saves at least this share of it. */
export const worthIt = (before: number, after: number) => after < before * 0.95;

// ── Which pictures it writes again ───────────────────────────────────────────────────────────

/** Why a picture is left as it is. */
export type Reason = 'cmyk' | 'indexed' | 'depth' | 'jbig2' | 'jpx' | 'fax' | 'mask' | 'other' | 'small' | 'broken';

export type Space = 'gray' | 'rgb' | 'cmyk' | 'indexed' | 'other';

/** What a picture's dictionary says, read by write.ts. */
export interface Facts {
  width: number;
  height: number;
  /** BitsPerComponent (1 when missing on a mask). */
  bits: number;
  /** Filter names without the slash, in order. */
  filters: string[];
  space: Space;
  /** A stencil mask (ImageMask true). */
  stencil: boolean;
  /** A Decode array other than the default, or a colour-key Mask array: exact colours matter. */
  exact: boolean;
  /** The stream's bytes as stored. */
  bytes: number;
}

export type Verdict = { ok: true; kind: 'jpeg' | 'raw' } | { ok: false; reason: Reason };

export function verdict(f: Facts): Verdict {
  const no = (reason: Reason): Verdict => ({ ok: false, reason });
  if (f.stencil) return no('mask');
  const filter = f.filters.length === 1 ? f.filters[0] : f.filters.length ? 'many' : 'none';
  if (filter === 'JBIG2Decode') return no('jbig2');
  if (filter === 'JPXDecode') return no('jpx');
  if (filter === 'CCITTFaxDecode') return no('fax');
  if (f.space === 'cmyk') return no('cmyk');
  if (f.space === 'indexed') return no('indexed');
  if (f.bits !== 8) return no('depth');
  if (f.space === 'other' || f.exact) return no('other');
  if (filter !== 'DCTDecode' && filter !== 'FlateDecode' && filter !== 'none') return no('other');
  if (f.bytes < MIN_BYTES || (f.width < MIN_SIDE && f.height < MIN_SIDE)) return no('small');
  return { ok: true, kind: filter === 'DCTDecode' ? 'jpeg' : 'raw' };
}

// ── How big a picture is drawn ───────────────────────────────────────────────────────────────

/** [a b c d e f], as PDF writes a matrix: x' = a·x + c·y + e, y' = b·x + d·y + f. */
export type Matrix = [number, number, number, number, number, number];
export const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

/** `m` applied first, then `n` (PDF's cm: the new CTM is multiply(M, CTM)). */
export function multiply(m: Matrix, n: Matrix): Matrix {
  return [
    m[0] * n[0] + m[1] * n[2],
    m[0] * n[1] + m[1] * n[3],
    m[2] * n[0] + m[3] * n[2],
    m[2] * n[1] + m[3] * n[3],
    m[4] * n[0] + m[5] * n[2] + n[4],
    m[4] * n[1] + m[5] * n[3] + n[5],
  ];
}

/** A Do in a content stream: the XObject's name (as in the resources) and the CTM it was drawn with. */
export interface Paint {
  name: string;
  m: Matrix;
}

const isSpace = (c: number) => c === 0 || c === 9 || c === 10 || c === 12 || c === 13 || c === 32;
const isDelim = (c: number) => c === 40 || c === 41 || c === 60 || c === 62 || c === 91 || c === 93 || c === 123 || c === 125 || c === 47 || c === 37;

/**
 * Every XObject a content stream draws, with the CTM at that moment: q, Q and cm followed, strings,
 * comments and inline pictures stepped over. `start` is the CTM the stream begins with.
 */
export function paints(b: Uint8Array, start: Matrix = IDENTITY): Paint[] {
  const out: Paint[] = [];
  const stack: Matrix[] = [];
  let ctm = start;
  let nums: number[] = [];
  let name: string | null = null;
  let i = 0;
  const n = b.length;
  while (i < n) {
    const c = b[i];
    if (isSpace(c)) {
      i++;
    } else if (c === 37) {
      // % a comment, to the end of the line
      while (i < n && b[i] !== 10 && b[i] !== 13) i++;
    } else if (c === 40) {
      // ( a string ), nested brackets and escapes inside
      let depth = 0;
      for (; i < n; i++) {
        if (b[i] === 92) i++;
        else if (b[i] === 40) depth++;
        else if (b[i] === 41 && --depth === 0) break;
      }
      i++;
    } else if (c === 60 && b[i + 1] !== 60) {
      // < a hex string >
      while (i < n && b[i] !== 62) i++;
      i++;
    } else if (c === 60 || c === 62 || c === 91 || c === 93 || c === 123 || c === 125) {
      i++;
    } else if (c === 47) {
      let j = i + 1;
      while (j < n && !isSpace(b[j]) && !isDelim(b[j])) j++;
      name = nameText(b, i + 1, j);
      i = j;
    } else {
      let j = i;
      while (j < n && !isSpace(b[j]) && !isDelim(b[j])) j++;
      const token = ascii(b, i, j);
      i = j;
      if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(token)) {
        nums.push(Number(token));
        continue;
      }
      if (token === 'q') stack.push(ctm);
      else if (token === 'Q') ctm = stack.pop() ?? ctm;
      else if (token === 'cm' && nums.length >= 6) ctm = multiply(nums.slice(-6) as Matrix, ctm);
      else if (token === 'Do' && name) out.push({ name, m: ctm });
      else if (token === 'BI') i = afterInlineImage(b, i);
      nums = [];
      name = null;
    }
  }
  return out;
}

function ascii(b: Uint8Array, from: number, to: number): string {
  let s = '';
  for (let k = from; k < to; k++) s += String.fromCharCode(b[k]);
  return s;
}

/** A name's text with its #xx escapes undone, as pdf-lib's decodeText() gives it. */
function nameText(b: Uint8Array, from: number, to: number): string {
  return ascii(b, from, to).replace(/#([0-9a-fA-F]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)));
}

/** Where the content goes on after an inline picture: past ID, its data and EI. */
function afterInlineImage(b: Uint8Array, i: number): number {
  const n = b.length;
  // ID, as a token of its own
  for (; i + 2 < n; i++) if (b[i] === 73 && b[i + 1] === 68 && isSpace(b[i - 1]) && isSpace(b[i + 2])) break;
  i += 3;
  // EI with white space either side (the data can't be parsed without decoding it)
  for (; i + 1 < n; i++) if (b[i] === 69 && b[i + 1] === 73 && isSpace(b[i - 1]) && (i + 2 >= n || isSpace(b[i + 2]))) return i + 2;
  return n;
}

/** The size a picture painted with CTM `m` has on the page, in points along its own width and height. */
export function drawnSize(m: Matrix): { w: number; h: number } {
  return { w: Math.hypot(m[0], m[1]), h: Math.hypot(m[2], m[3]) };
}

export type Basis = 'drawn' | 'page';

export interface Target {
  width: number;
  height: number;
  /** Whether the size came from where it's drawn, or (not found) from its page. */
  basis: Basis;
  /** Its resolution before and after, in dots per inch (along its less sharp side). */
  before: number;
  after: number;
}

/**
 * The pixels a picture `width` × `height` needs at `dpi`, never more than it has: from the size it's
 * drawn at (the biggest, when it's drawn more than once), else as if its long side spanned its page's.
 */
export function targetSize(width: number, height: number, drawn: { w: number; h: number } | null, page: { w: number; h: number }, dpi: number): Target {
  const basis: Basis = drawn && drawn.w > 0 && drawn.h > 0 ? 'drawn' : 'page';
  // Points along the picture's width and height.
  const [pw, ph] = basis === 'drawn' ? [drawn!.w, drawn!.h] : [(Math.max(page.w, page.h) * width) / Math.max(width, height), (Math.max(page.w, page.h) * height) / Math.max(width, height)];
  const before = Math.min((width * 72) / pw, (height * 72) / ph);
  const scale = Math.min(1, Math.max((dpi * pw) / 72 / width, (dpi * ph) / 72 / height));
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  return { width: w, height: h, basis, before: Math.round(before), after: Math.round(Math.min((w * 72) / pw, (h * 72) / ph)) };
}

// ── The pixels inside a stream ───────────────────────────────────────────────────────────────

export interface Predictor {
  predictor: number;
  colors: number;
  bits: number;
  columns: number;
}

/**
 * The samples behind a Flate stream's predictor: PNG's (10–15, a filter byte per row) or TIFF's 2
 * (8 bits). `data` is already inflated. Rows that are cut short end the picture.
 */
export function unpredict(data: Uint8Array, p: Predictor): Uint8Array {
  if (p.predictor < 2) return data;
  const bpp = Math.max(1, Math.ceil((p.colors * p.bits) / 8));
  const row = Math.ceil((p.columns * p.colors * p.bits) / 8);
  if (p.predictor === 2) {
    if (p.bits !== 8) return data;
    const out = data.slice();
    for (let r = 0; r + row <= out.length; r += row) for (let k = bpp; k < row; k++) out[r + k] = (out[r + k] + out[r + k - bpp]) & 255;
    return out;
  }
  const rows = Math.floor(data.length / (row + 1));
  const out = new Uint8Array(rows * row);
  for (let r = 0; r < rows; r++) {
    const type = data[r * (row + 1)];
    const src = r * (row + 1) + 1;
    const at = r * row;
    for (let k = 0; k < row; k++) {
      const x = data[src + k];
      const left = k >= bpp ? out[at + k - bpp] : 0;
      const up = r ? out[at - row + k] : 0;
      const upLeft = r && k >= bpp ? out[at - row + k - bpp] : 0;
      let v: number;
      if (type === 1) v = x + left;
      else if (type === 2) v = x + up;
      else if (type === 3) v = x + ((left + up) >> 1);
      else if (type === 4) v = x + paeth(left, up, upLeft);
      else v = x;
      out[at + k] = v & 255;
    }
  }
  return out;
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

/** 8-bit grey or RGB samples as RGBA, for an ImageData. Null when there are too few. */
export function toRgba(samples: Uint8Array, width: number, height: number, colors: 1 | 3): Uint8ClampedArray | null {
  const count = width * height;
  if (samples.length < count * colors) return null;
  const out = new Uint8ClampedArray(count * 4);
  for (let p = 0; p < count; p++) {
    const o = p * 4;
    if (colors === 1) {
      out[o] = out[o + 1] = out[o + 2] = samples[p];
    } else {
      out[o] = samples[p * 3];
      out[o + 1] = samples[p * 3 + 1];
      out[o + 2] = samples[p * 3 + 2];
    }
    out[o + 3] = 255;
  }
  return out;
}

// ── JPEGs ────────────────────────────────────────────────────────────────────────────────────

/** A JPEG's size and number of colour components, from its frame header. */
export function jpegInfo(b: Uint8Array): { width: number; height: number; components: number } | null {
  let i = 2;
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1];
    if (marker === 0xff) {
      i++;
      continue;
    }
    const length = (b[i + 2] << 8) | b[i + 3];
    // SOF0–SOF15, but not DHT (C4), JPG (C8) or DAC (CC)
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: (b[i + 5] << 8) | b[i + 6], width: (b[i + 7] << 8) | b[i + 8], components: b[i + 9] };
    }
    if (marker === 0xda) return null;
    i += 2 + length;
  }
  return null;
}

/**
 * A JPEG without its APP1 segments (EXIF, XMP): a PDF reader ignores a camera's orientation, but a
 * browser decoding the bytes would turn the picture by it.
 */
export function withoutExif(b: Uint8Array): Uint8Array {
  const keep: [number, number][] = [[0, 2]];
  let i = 2;
  let cut = false;
  while (i + 4 <= b.length && b[i] === 0xff) {
    const marker = b[i + 1];
    if (marker === 0xff) {
      i++;
      continue;
    }
    const end = i + 2 + ((b[i + 2] << 8) | b[i + 3]);
    if (marker === 0xe1) cut = true;
    else keep.push([i, end]);
    if (marker === 0xda) {
      keep[keep.length - 1] = [i, b.length];
      break;
    }
    i = end;
  }
  if (!cut) return b;
  const out = new Uint8Array(keep.reduce((sum, [s, e]) => sum + e - s, 0));
  let at = 0;
  for (const [s, e] of keep) {
    out.set(b.subarray(s, e), at);
    at += e - s;
  }
  return out;
}

// ── To a size ────────────────────────────────────────────────────────────────────────────────

/**
 * The sharpest step whose file fits under `target`, found by halving (the sizes fall step by step).
 * `sizeAt` writes the file at a step and says how big it is. When even the last step doesn't fit,
 * that's the answer, with `reached` false.
 */
export async function pickStep(count: number, sizeAt: (index: number) => Promise<number>, target: number): Promise<{ index: number; bytes: number; reached: boolean }> {
  const first = await sizeAt(0);
  if (first <= target) return { index: 0, bytes: first, reached: true };
  let lo = 0;
  let hi = count - 1;
  let best = await sizeAt(hi);
  if (best > target) return { index: hi, bytes: best, reached: false };
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    const bytes = await sizeAt(mid);
    if (bytes <= target) {
      hi = mid;
      best = bytes;
    } else lo = mid;
  }
  return { index: hi, bytes: best, reached: true };
}
