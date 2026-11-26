// F-113 Upscale a photo: the tiling around the model, with no DOM, so the tests run it in node with a
// stand-in for the model.
//
// Real-ESRGAN general x4v3 (shared/models.mjs) takes exactly 128 × 128 pixels and gives 512 × 512.
// A photo is cut into tiles that overlap by at least 16 px, spread evenly so the last one ends at
// the edge; each tile's result is weighted (1 in its middle, falling off linearly over 64 output
// pixels towards a side that a neighbour shares) and every output pixel is the weighted mean of the
// tiles over it, so no seam can show. Rows are finished band by band: the sums never hold more than
// one tile's height of the output. 2× is the 4× result halved by averaging each 2 × 2 block.

/** The model's input side, and how much bigger its output is. */
export const TILE = 128;
export const SCALE = 4;
/** The least overlap between neighbouring tiles, in input pixels. */
export const OVERLAP = 16;
/** The longest side the tool takes (4× of it is 4096, Safari's largest canvas). */
export const CAP = 1024;

export type Factor = 2 | 4;

/** Where the tiles start along one side: evenly spread, the first at 0 and the last at the end. */
export function positions(size: number, tile = TILE, overlap = OVERLAP): number[] {
  if (size <= tile) return [0];
  const n = Math.ceil((size - tile) / (tile - overlap)) + 1;
  return Array.from({ length: n }, (_, i) => Math.round((i * (size - tile)) / (n - 1)));
}

/** How many tiles a photo takes. */
export const tileCount = (width: number, height: number) => positions(width).length * positions(height).length;

/** A tile's weights along one side: 1, falling off towards a side a neighbour shares. */
export function weights(index: number, count: number, length: number, ramp = OVERLAP * SCALE): Float32Array {
  const out = new Float32Array(length);
  for (let j = 0; j < length; j++) {
    const left = index > 0 ? Math.min(1, (j + 0.5) / ramp) : 1;
    const right = index < count - 1 ? Math.min(1, (length - j - 0.5) / ramp) : 1;
    out[j] = Math.min(left, right);
  }
  return out;
}

/**
 * One tile of the photo as the model takes it: planar RGB in 0–1 (NCHW), `tile` square, starting at
 * (x0, y0). Where the photo is smaller than a tile, its last row and column repeat.
 */
export function tileInput(rgba: ArrayLike<number>, width: number, height: number, x0: number, y0: number, tile = TILE): Float32Array {
  const n = tile * tile;
  const out = new Float32Array(3 * n);
  for (let ty = 0; ty < tile; ty++) {
    const sy = Math.min(height - 1, y0 + ty);
    for (let tx = 0; tx < tile; tx++) {
      const sx = Math.min(width - 1, x0 + tx);
      const s = (sy * width + sx) * 4;
      const d = ty * tile + tx;
      out[d] = rgba[s] / 255;
      out[d + n] = rgba[s + 1] / 255;
      out[d + 2 * n] = rgba[s + 2] / 255;
    }
  }
  return out;
}

/** The model: planar RGB 0–1 of one tile in, planar RGB 0–1 of 4× the size out. */
export type Run = (input: Float32Array) => Promise<Float32Array>;

export interface UpscaleOptions {
  /** After each tile: how many are done, of how many. */
  onTile?: (done: number, total: number) => void;
  /** Asked before each tile; true stops the work (it throws `Stopped`). */
  stopped?: () => boolean;
}

export class Stopped extends Error {}

/** RGBA in (alpha ignored), RGBA 4× the size out (alpha 255). */
export async function upscale(rgba: ArrayLike<number>, width: number, height: number, run: Run, { onTile, stopped }: UpscaleOptions = {}): Promise<Uint8ClampedArray> {
  const O = TILE * SCALE;
  const xs = positions(width);
  const ys = positions(height);
  const W = width * SCALE;
  const H = height * SCALE;
  const out = new Uint8ClampedArray(W * H * 4);
  const acc = new Float32Array(W * O * 3);
  const sum = new Float32Array(W * O);
  const tileW = Math.min(TILE, width) * SCALE;
  const tileH = Math.min(TILE, height) * SCALE;
  const wxs = xs.map((_, i) => weights(i, xs.length, tileW));
  const total = xs.length * ys.length;
  let done = 0;
  let top = 0;

  // Rows from `top` up to `to` are final: write them out and move the rest of the band up.
  const flush = (to: number) => {
    const rows = to - top;
    if (rows <= 0) return;
    for (let r = 0; r < rows; r++) {
      for (let x = 0; x < W; x++) {
        const a = r * W + x;
        const k = sum[a] || 1;
        const o = ((top + r) * W + x) * 4;
        out[o] = Math.round(Math.min(1, Math.max(0, acc[a * 3] / k)) * 255);
        out[o + 1] = Math.round(Math.min(1, Math.max(0, acc[a * 3 + 1] / k)) * 255);
        out[o + 2] = Math.round(Math.min(1, Math.max(0, acc[a * 3 + 2] / k)) * 255);
        out[o + 3] = 255;
      }
    }
    acc.copyWithin(0, rows * W * 3);
    acc.fill(0, Math.max(0, (O - rows) * W * 3));
    sum.copyWithin(0, rows * W);
    sum.fill(0, Math.max(0, (O - rows) * W));
    top = to;
  };

  for (let yi = 0; yi < ys.length; yi++) {
    const oy = ys[yi] * SCALE;
    flush(oy);
    const wy = weights(yi, ys.length, tileH);
    for (let xi = 0; xi < xs.length; xi++) {
      if (stopped?.()) throw new Stopped('stopped');
      const res = await run(tileInput(rgba, width, height, xs[xi], ys[yi]));
      const ox = xs[xi] * SCALE;
      const wx = wxs[xi];
      const plane = O * O;
      for (let ty = 0; ty < tileH; ty++) {
        const row = (oy + ty - top) * W + ox;
        const wyv = wy[ty];
        for (let tx = 0; tx < tileW; tx++) {
          const k = wx[tx] * wyv;
          const a = row + tx;
          const s = ty * O + tx;
          acc[a * 3] += res[s] * k;
          acc[a * 3 + 1] += res[s + plane] * k;
          acc[a * 3 + 2] += res[s + 2 * plane] * k;
          sum[a] += k;
        }
      }
      done++;
      onTile?.(done, total);
    }
  }
  flush(H);
  return out;
}

/** RGBA halved: each 2 × 2 block averaged, its colour weighted by its alpha. */
export function half(rgba: ArrayLike<number>, width: number, height: number): Uint8ClampedArray {
  const w = Math.floor(width / 2);
  const h = Math.floor(height / 2);
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = [((2 * y) * width + 2 * x) * 4, ((2 * y) * width + 2 * x + 1) * 4, ((2 * y + 1) * width + 2 * x) * 4, ((2 * y + 1) * width + 2 * x + 1) * 4];
      let a = 0;
      for (const p of i) a += rgba[p + 3];
      const o = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        let v = 0;
        if (a > 0) {
          for (const p of i) v += rgba[p + c] * rgba[p + 3];
          out[o + c] = Math.round(v / a);
        } else {
          for (const p of i) v += rgba[p + c];
          out[o + c] = Math.round(v / 4);
        }
      }
      out[o + 3] = Math.round(a / 4);
    }
  }
  return out;
}

/** Whether any pixel is less than opaque. */
export function hasAlpha(rgba: ArrayLike<number>): boolean {
  for (let i = 3; i < rgba.length; i += 4) if (rgba[i] < 255) return true;
  return false;
}

/**
 * Fully transparent pixels take the colour of their nearest visible neighbours, `passes` pixels
 * deep, so the model doesn't see a black ground at an edge and draw a dark fringe. Alpha stays.
 */
export function bleed(rgba: ArrayLike<number>, width: number, height: number, passes = 6): Uint8ClampedArray {
  const out = Uint8ClampedArray.from(rgba as ArrayLike<number>);
  let known = new Uint8Array(width * height);
  for (let i = 0; i < known.length; i++) known[i] = out[i * 4 + 3] > 0 ? 1 : 0;
  for (let pass = 0; pass < passes; pass++) {
    const next = known.slice();
    let changed = false;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        if (known[i]) continue;
        let r = 0;
        let g = 0;
        let b = 0;
        let n = 0;
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const j = ny * width + nx;
          if (!known[j]) continue;
          r += out[j * 4];
          g += out[j * 4 + 1];
          b += out[j * 4 + 2];
          n++;
        }
        if (n) {
          out[i * 4] = Math.round(r / n);
          out[i * 4 + 1] = Math.round(g / n);
          out[i * 4 + 2] = Math.round(b / n);
          next[i] = 1;
          changed = true;
        }
      }
    }
    known = next;
    if (!changed) break;
  }
  return out;
}

/** The size the tool works at: the photo's own, or a copy fitted into the cap when asked. */
export function fitCap(width: number, height: number, cap = CAP): { width: number; height: number; over: boolean } {
  const long = Math.max(width, height);
  if (long <= cap) return { width, height, over: false };
  const k = cap / long;
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)), over: true };
}

/** The name's suffix per factor. */
export const suffix = (factor: Factor) => `${factor}x`;
