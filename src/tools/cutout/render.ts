// F-111 Remove background: the canvas work. The mask lives in a canvas's alpha (white everywhere,
// see-through where the background is), so scaling it up is the canvas's smooth scaling and a brush
// stroke is a round-capped line: drawn on for Keep, cut out ('destination-out') for Remove. The same
// `paint` draws a stroke on the small mask the editor shows and on the full one a result is made from.

import { makeCanvas } from '../../lib/images.ts';
import { bbox, edgeWidth, outline, type Stroke } from './cutout.ts';

export type AnyCanvas = HTMLCanvasElement | OffscreenCanvas;
type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

const ctx = (c: AnyCanvas) => c.getContext('2d') as Ctx;

/** Alpha as a canvas: white, with that alpha. */
export function alphaCanvas(alpha: ArrayLike<number>, width: number, height: number): AnyCanvas {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = 255;
    data[i * 4 + 3] = alpha[i];
  }
  const c = makeCanvas(width, height);
  ctx(c).putImageData(new ImageData(data, width, height), 0, 0);
  return c;
}

/** The alpha of a canvas, as an array. */
export function alphaOf(c: AnyCanvas): Uint8ClampedArray {
  const d = ctx(c).getImageData(0, 0, c.width, c.height).data;
  const out = new Uint8ClampedArray(c.width * c.height);
  for (let i = 0; i < out.length; i++) out[i] = d[i * 4 + 3];
  return out;
}

/** One stroke on a mask drawn at `k` times the working size; from point `from` on (x index), for
 *  the part of a stroke still being drawn. */
export function paint(g: Ctx, s: Stroke, k: number, from = 0) {
  g.save();
  g.globalCompositeOperation = s.mode === 'keep' ? 'source-over' : 'destination-out';
  g.fillStyle = g.strokeStyle = '#fff';
  g.lineWidth = 2 * s.r * k;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const p = s.points;
  if (p.length <= 2) {
    // A tap: one round dab.
    g.beginPath();
    g.arc(p[0] * k, p[1] * k, s.r * k, 0, Math.PI * 2);
    g.fill();
  } else {
    g.beginPath();
    const start = Math.max(0, from - 2);
    g.moveTo(p[start] * k, p[start + 1] * k);
    for (let i = start + 2; i + 1 < p.length; i += 2) g.lineTo(p[i] * k, p[i + 1] * k);
    g.stroke();
  }
  g.restore();
}

/** The model's mask scaled to a size, with the strokes painted on (all in working pixels, × k). */
export function maskAt(base: AnyCanvas, strokes: Stroke[], width: number, height: number, k: number, into?: AnyCanvas): AnyCanvas {
  const c = into ?? makeCanvas(width, height);
  const g = ctx(c);
  g.clearRect(0, 0, c.width, c.height);
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.drawImage(base as CanvasImageSource, 0, 0, width, height);
  for (const s of strokes) paint(g, s, k);
  return c;
}

/** The photo with the mask as its alpha. */
export function cut(photo: CanvasImageSource, mask: AnyCanvas, width: number, height: number, into?: AnyCanvas): AnyCanvas {
  const c = into ?? makeCanvas(width, height);
  const g = ctx(c);
  g.save();
  g.clearRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = 'source-over';
  g.drawImage(photo, 0, 0, width, height);
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(mask as CanvasImageSource, 0, 0, width, height);
  g.restore();
  return c;
}

/** The cut-out on a colour. */
export function onColour(cutout: AnyCanvas, colour: string): AnyCanvas {
  const c = makeCanvas(cutout.width, cutout.height);
  const g = ctx(c);
  g.fillStyle = colour;
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(cutout as CanvasImageSource, 0, 0);
  return c;
}

/** The largest canvas Safari draws (4096 × 4096). */
const MAX_AREA = 16_777_216;

/**
 * A sticker: the cut-out with a white edge around it, cropped to the edge. The edge is worked out on
 * the mask at up to 1024 px (an exact distance, so it's round) and drawn up smoothly. Null when the
 * mask holds no subject.
 */
export function sticker(cutout: AnyCanvas, mask: AnyCanvas): AnyCanvas | null {
  const W = cutout.width;
  const H = cutout.height;
  const k = Math.min(1, 1024 / Math.max(W, H));
  const ws = Math.max(1, Math.round(W * k));
  const hs = Math.max(1, Math.round(H * k));
  const small = makeCanvas(ws, hs);
  const g = ctx(small);
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.drawImage(mask as CanvasImageSource, 0, 0, ws, hs);
  const a = alphaOf(small);
  const subject = bbox(a, ws, hs);
  if (!subject) return null;
  const edge = edgeWidth(subject.w / k, subject.h / k) * k;
  const pad = Math.ceil(edge) + 2;
  const PW = ws + 2 * pad;
  const PH = hs + 2 * pad;
  const padded = new Uint8ClampedArray(PW * PH);
  for (let y = 0; y < hs; y++) padded.set(a.subarray(y * ws, (y + 1) * ws), (y + pad) * PW + pad);
  const ring = outline(padded, PW, PH, edge);
  const box = bbox(ring, PW, PH, 1)!;
  // The crop, in the photo's pixels (the padded grid's (i, j) is ((i - pad) / k, (j - pad) / k)),
  // with a little clear margin so the edge's soft rim isn't cut off.
  const margin = Math.max(2, Math.round(edge / k / 4));
  const ox = Math.floor((box.x - pad) / k) - margin;
  const oy = Math.floor((box.y - pad) / k) - margin;
  const sw = Math.ceil(box.w / k) + 2 * margin;
  const sh = Math.ceil(box.h / k) + 2 * margin;
  const sc = Math.min(1, Math.sqrt(MAX_AREA / (sw * sh)));
  const out = makeCanvas(Math.max(1, Math.round(sw * sc)), Math.max(1, Math.round(sh * sc)));
  const o = ctx(out);
  o.imageSmoothingEnabled = true;
  o.imageSmoothingQuality = 'high';
  o.drawImage(alphaCanvas(ring, PW, PH) as CanvasImageSource, (-pad / k - ox) * sc, (-pad / k - oy) * sc, (PW / k) * sc, (PH / k) * sc);
  o.drawImage(cutout as CanvasImageSource, -ox * sc, -oy * sc, W * sc, H * sc);
  return out;
}

/** Lets a big canvas's memory go at once (Safari keeps it until the canvas is collected otherwise). */
export function release(...canvases: (AnyCanvas | null | undefined)[]) {
  for (const c of canvases) {
    if (!c) continue;
    c.width = 0;
    c.height = 0;
  }
}
