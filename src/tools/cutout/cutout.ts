// F-111 Remove background: the arithmetic around the model, with no DOM, so the tests run it in node.
//
// The model (ormbg, shared/models.mjs) takes the photo squeezed to 1024 × 1024 and gives a mask of
// the same size: how sure it is, per pixel, that the pixel is the subject. `levels` turns that into
// alpha (stretched by its own darkest and lightest value, with a hair of clipping so the background
// is really clear and the subject really solid). The tool scales it up to the photo smoothly; the
// brush then paints on the mask at the photo's own size (`stamps` says where). The sticker's white
// edge is a distance away from the subject (`outline`, an exact Euclidean distance transform).

/** The model's square input and output. */
export const SIDE = 1024;
/** The longest side the tool works at (Safari's canvases stop at 4096 × 4096 = 16.7 MP). */
export const CAP = 4096;

/** The size the tool works at: the photo's own, or fitted into the cap. */
export function workSize(width: number, height: number, cap = CAP): { width: number; height: number; scaled: boolean } {
  const long = Math.max(width, height);
  if (long <= cap) return { width, height, scaled: false };
  const k = cap / long;
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)), scaled: true };
}

/**
 * The model's output as alpha, 0–255: stretched between its own minimum and maximum, then a little
 * clipped at both ends (`clip` of the range) so near-certain background is clear and near-certain
 * subject is solid; what's between stays soft (hair, a blurred edge).
 */
export function levels(mask: Float32Array, clip = 0.03): Uint8ClampedArray {
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < mask.length; i++) {
    const v = mask[i];
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const out = new Uint8ClampedArray(mask.length);
  const span = max - min;
  if (!(span > 1e-6)) return out;
  const lo = clip;
  const hi = 1 - clip;
  for (let i = 0; i < mask.length; i++) {
    const t = ((mask[i] - min) / span - lo) / (hi - lo);
    out[i] = t <= 0 ? 0 : t >= 1 ? 255 : Math.round(t * 255);
  }
  return out;
}

export type BrushMode = 'keep' | 'remove';

/** One stroke of the brush, in the photo's pixels (at the working size). */
export interface Stroke {
  mode: BrushMode;
  /** The brush's radius. */
  r: number;
  /** x, y, x, y … */
  points: number[];
}

/** A brush's radius in the photo's pixels from its size on screen (a diameter in CSS px). */
export const brushRadius = (screenDiameter: number, photoWidth: number, shownWidth: number) => Math.max(1, (screenDiameter / 2) * (photoWidth / Math.max(1, shownWidth)));

/** The sizes the brush slider offers, as a diameter on screen. */
export const BRUSH = { min: 8, max: 120, initial: 40 };

/**
 * The fewest dabs of radius `r` along a stroke so the line between them leaves no gap: spaced a
 * quarter of the radius apart. The tool draws strokes as round-capped lines, so this is for the
 * tests and for clipping work to the stroke's box.
 */
export function stamps(points: number[], r: number): number[] {
  if (points.length < 2) return [];
  const out = [points[0], points[1]];
  const step = Math.max(0.5, r / 4);
  for (let i = 2; i + 1 < points.length; i += 2) {
    const x0 = points[i - 2];
    const y0 = points[i - 1];
    const dx = points[i] - x0;
    const dy = points[i + 1] - y0;
    const n = Math.ceil(Math.hypot(dx, dy) / step);
    for (let k = 1; k <= n; k++) out.push(x0 + (dx * k) / n, y0 + (dy * k) / n);
  }
  return out;
}

/** What a stroke covers, padded by its radius, in whole pixels inside the photo. */
export function strokeBox(s: Stroke, width: number, height: number): { x: number; y: number; w: number; h: number } | null {
  if (s.points.length < 2) return null;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (let i = 0; i + 1 < s.points.length; i += 2) {
    x0 = Math.min(x0, s.points[i]);
    x1 = Math.max(x1, s.points[i]);
    y0 = Math.min(y0, s.points[i + 1]);
    y1 = Math.max(y1, s.points[i + 1]);
  }
  const x = Math.max(0, Math.floor(x0 - s.r - 1));
  const y = Math.max(0, Math.floor(y0 - s.r - 1));
  const r = Math.min(width, Math.ceil(x1 + s.r + 1));
  const b = Math.min(height, Math.ceil(y1 + s.r + 1));
  return r > x && b > y ? { x, y, w: r - x, h: b - y } : null;
}

/** The smallest box holding every pixel at or over `threshold`, or null when there's none. */
export function bbox(alpha: ArrayLike<number>, width: number, height: number, threshold = 128): { x: number; y: number; w: number; h: number } | null {
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      if (alpha[row + x] >= threshold) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** The sticker edge's width: 3 % of the subject's longer side, at least 4 px. */
export const edgeWidth = (subjectW: number, subjectH: number) => Math.max(4, Math.round(Math.max(subjectW, subjectH) * 0.03));

const INF = 1e20;

/** Felzenszwalb and Huttenlocher's 1D squared distance transform of f (n values) into d. */
function edt1(f: Float64Array, n: number, d: Float64Array, v: Int32Array, z: Float64Array) {
  let k = 0;
  v[0] = 0;
  z[0] = -INF;
  z[1] = INF;
  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k--;
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = INF;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    d[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
  }
}

/** Each pixel's distance to the nearest pixel at or over `threshold` (Infinity when there's none). */
export function distance(alpha: ArrayLike<number>, width: number, height: number, threshold = 128): Float64Array {
  const n = Math.max(width, height);
  const f = new Float64Array(n);
  const d = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  const grid = new Float64Array(width * height);
  for (let i = 0; i < grid.length; i++) grid[i] = alpha[i] >= threshold ? 0 : INF;
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) f[y] = grid[y * width + x];
    edt1(f, height, d, v, z);
    for (let y = 0; y < height; y++) grid[y * width + x] = d[y];
  }
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) f[x] = grid[row + x];
    edt1(f, width, d, v, z);
    for (let x = 0; x < width; x++) grid[row + x] = d[x] >= INF / 2 ? Infinity : Math.sqrt(d[x]);
  }
  return grid;
}

/**
 * The sticker's white edge as alpha: solid up to `radius` from the subject, with a pixel of
 * smoothing at its rim, so it's round at any size.
 */
export function outline(alpha: ArrayLike<number>, width: number, height: number, radius: number): Uint8ClampedArray {
  const dist = distance(alpha, width, height);
  const out = new Uint8ClampedArray(width * height);
  for (let i = 0; i < out.length; i++) {
    const t = radius - dist[i] + 0.5;
    out[i] = t >= 1 ? 255 : t <= 0 ? 0 : Math.round(t * 255);
  }
  return out;
}

/** A colour typed or picked as #rrggbb, or null. */
export function hex(value: string): string | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(value.trim());
  return m ? `#${m[1].toLowerCase()}` : null;
}

/** The grounds offered next to the colour picker. */
export const GROUNDS = ['#ffffff', '#f1efe9', '#000000'];

export type Result = 'transparent' | 'colour' | 'sticker';

/** What a result is saved as: a sticker and a cut-out keep their transparency (PNG). */
export function resultType(result: Result, colourType: string): string {
  return result === 'colour' ? colourType : 'image/png';
}

/** The name's suffix per result. */
export const SUFFIX: Record<Result, string> = { transparent: 'cutout', colour: 'cutout', sticker: 'sticker' };
