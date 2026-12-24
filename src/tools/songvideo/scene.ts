// Song to video's picture at one moment, drawn on any canvas: the preview draws it small, the video
// at full size, the same code, so what's seen is what's saved.

import { BARS } from '../songcut/spectrum.ts';
import { contain, cover, inkOn, layout, turnAt, zoomAt, type Fit, type Ground, type Layout, type Moves, type Place } from './songvideo.ts';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type Pixels = HTMLCanvasElement;

export interface Scene {
  picture: Pixels | null;
  /** The picture small and soft, for the ground. */
  soft: Pixels | null;
  fit: Fit;
  ground: Ground;
  colour: string;
  place: Place;
  moves: Moves;
  title: string;
  artist: string;
  /** Seconds the video runs. */
  length: number;
  /** The bars at a moment of the video. */
  bars: (t: number) => Float32Array | null;
  wave: Float32Array;
}

export const FACE = "'Schibsted Grotesk Variable', 'Helvetica Neue', Arial, sans-serif";
export const loadFace = () => Promise.all([document.fonts.load(`800 100px ${FACE}`), document.fonts.load(`500 100px ${FACE}`)]).catch(() => []);

/** A picture on a canvas of its own, no larger than a video ever needs. */
export function pixelsOf(bitmap: ImageBitmap): Pixels {
  const k = Math.min(1, 2880 / Math.max(bitmap.width, bitmap.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bitmap.width * k));
  c.height = Math.max(1, Math.round(bitmap.height * k));
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, c.width, c.height);
  return c;
}

/** Blurred by making it tiny and growing it again in steps: Safari's canvas has no blur filter. */
export function soften(picture: Pixels): Pixels {
  const ratio = picture.height / picture.width;
  let from: Pixels = picture;
  const step = (w: number) => {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(w * ratio));
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(from, 0, 0, c.width, c.height);
    from = c;
  };
  // Down by halves (one big step would skip pixels), then up again.
  for (let w = picture.width / 2; w > 28; w /= 2) step(w);
  step(14);
  for (const w of [28, 56, 112, 224, 448]) step(w);
  return from;
}

function round(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
}

/** A line of words that fits: smaller down to 60 %, then cut with an ellipsis. */
function words(ctx: Ctx, text: string, x: number, y: number, size: number, weight: number, room: number) {
  const set = (px: number) => (ctx.font = `${weight} ${px}px ${FACE}`);
  set(size);
  const wide = ctx.measureText(text).width;
  if (wide > room) set(Math.max(size * 0.6, (size * room) / wide));
  let shown = text;
  while (shown.length > 1 && ctx.measureText(shown).width > room) shown = `${shown.replace(/…$/, '').slice(0, -1).trimEnd()}…`;
  ctx.fillText(shown, x, y);
}

function record(ctx: Ctx, s: Scene, cx: number, cy: number, r: number, t: number) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.beginPath();
  ctx.arc(0, r * 0.03, r * 1.012, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#141414';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  // The grooves, and the light lying still on them while the record turns.
  ctx.lineWidth = Math.max(0.5, r * 0.0025);
  for (let k = 0.6; k < 0.975; k += 0.022) {
    ctx.strokeStyle = Math.round(k * 1000) % 5 ? 'rgba(255, 255, 255, 0.07)' : 'rgba(255, 255, 255, 0.13)';
    ctx.beginPath();
    ctx.arc(0, 0, r * k, 0, Math.PI * 2);
    ctx.stroke();
  }
  const light = ctx.createConicGradient(-0.9 - Math.PI / 4, 0, 0);
  for (const half of [0, 0.5]) {
    light.addColorStop(half, 'rgba(255, 255, 255, 0)');
    light.addColorStop(half + 0.125, 'rgba(255, 255, 255, 0.17)');
    light.addColorStop(half + 0.25, 'rgba(255, 255, 255, 0)');
  }
  light.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.985, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(turnAt(t));
  const label = r * 0.56;
  ctx.beginPath();
  ctx.arc(0, 0, label, 0, Math.PI * 2);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = s.colour;
  ctx.fillRect(-label, -label, label * 2, label * 2);
  if (s.picture) {
    const b = cover(s.picture.width, s.picture.height, label * 2, label * 2, s.place);
    ctx.drawImage(s.picture, b.x - label, b.y - label, b.w, b.h);
  } else {
    // A plain label still shows that it turns.
    ctx.fillStyle = inkOn(s.colour);
    ctx.fillRect(-label * 0.62, -label * 0.5, label * 0.5, label * 0.07);
    ctx.fillRect(-label * 0.62, -label * 0.34, label * 0.32, label * 0.07);
  }
  ctx.restore();
  ctx.fillStyle = '#141414';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.022, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

const layer = (W: number, H: number, draw: (ctx: CanvasRenderingContext2D) => void): Pixels => {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  draw(ctx);
  return c;
};

/** What stays the same from frame to frame, drawn once for a scene at a size: everything under the
 *  bars, or, when the picture itself moves, what's behind it and what's in front of it. */
interface Layers {
  W: number;
  H: number;
  back: Pixels;
  front: Pixels | null;
}
const kept = new WeakMap<Scene, Layers>();

function layers(s: Scene, W: number, H: number, l: Layout): Layers {
  const had = kept.get(s);
  if (had && had.W === W && had.H === H) return had;
  const moves = s.fit === 'record' || (s.moves === 'zoom' && !!s.picture);
  const back = layer(W, H, (ctx) => {
    ground(ctx, W, H, s);
    if (moves) return;
    picture(ctx, W, H, s, l, 0);
    front(ctx, W, H, s, l);
  });
  const made = { W, H, back, front: moves ? layer(W, H, (ctx) => front(ctx, W, H, s, l)) : null };
  kept.set(s, made);
  return made;
}

const softened = (s: Scene) => s.fit !== 'fill' && s.ground === 'blur' && s.soft;

/** The colour, always (a cut-out picture shows it), and the soft picture over it. */
function ground(ctx: Ctx, W: number, H: number, s: Scene) {
  ctx.fillStyle = s.colour;
  ctx.fillRect(0, 0, W, H);
  const soft = softened(s);
  if (!soft) return;
  const b = cover(soft.width, soft.height, W, H, { zoom: 1.08, x: 0.5, y: 0.5 });
  ctx.drawImage(soft, b.x, b.y, b.w, b.h);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.fillRect(0, 0, W, H);
}

/** The picture, or the record it's the label of, at `t`. */
function picture(ctx: Ctx, W: number, H: number, s: Scene, l: Layout, t: number) {
  const zooms = s.moves === 'zoom';
  const slow = zooms ? zoomAt(t, s.length) : 1;
  // Room to come closer in without leaving its place.
  const k = zooms ? slow * 0.89 : 1;
  const p = s.picture;
  if (s.fit === 'record') {
    const r = (Math.min(l.picture.w, l.picture.h) / 2) * k;
    record(ctx, s, l.picture.x + l.picture.w / 2, l.picture.y + l.picture.h / 2, r, t);
  } else if (p && s.fit === 'fill') {
    // Closer around the middle of the frame, on top of where it was put.
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.scale(slow, slow);
    ctx.translate(-W / 2, -H / 2);
    const b = cover(p.width, p.height, W, H, s.place);
    ctx.drawImage(p, b.x, b.y, b.w, b.h);
    ctx.restore();
  } else if (p) {
    const b = contain(p.width, p.height, l.picture, l.u);
    ctx.drawImage(p, b.x + (b.w * (1 - k)) / 2, b.y + (b.h * (1 - k)) / 2, b.w * k, b.h * k);
  }
}

const inkFor = (s: Scene) => ((s.fit === 'fill' && s.picture) || softened(s) ? '#ffffff' : inkOn(s.colour));

/** The shade under the words on a picture that fills the frame, and the words. */
function front(ctx: Ctx, W: number, H: number, s: Scene, l: Layout) {
  if (s.fit === 'fill' && s.picture && (l.moving || s.title || s.artist)) {
    const from = Math.max(0, l.picture.y + l.picture.h - 180 * l.u);
    const g = ctx.createLinearGradient(0, from, 0, H);
    g.addColorStop(0, 'rgba(0, 0, 0, 0)');
    g.addColorStop(0.45, 'rgba(0, 0, 0, 0.45)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0.72)');
    ctx.fillStyle = g;
    ctx.fillRect(0, from, W, H - from);
  }
  ctx.fillStyle = inkFor(s);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = l.text.middle ? 'center' : 'left';
  if (l.text.title) words(ctx, s.title, l.text.x, l.text.title.y, l.text.title.size, 800, l.text.w);
  if (l.text.artist) {
    ctx.globalAlpha = 0.82;
    words(ctx, s.artist, l.text.x, l.text.artist.y, l.text.artist.size, 500, l.text.w);
    ctx.globalAlpha = 1;
  }
}

/** The video at `t` seconds, on a canvas `W` × `H`. */
export function drawScene(ctx: Ctx, W: number, H: number, s: Scene, t: number) {
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const l = layout(W, H, s.fit, s.moves, { title: !!s.title, artist: !!s.artist });
  const still = layers(s, W, H, l);
  ctx.drawImage(still.back, 0, 0);
  if (still.front) {
    picture(ctx, W, H, s, l, t);
    ctx.drawImage(still.front, 0, 0);
  }
  ctx.fillStyle = inkFor(s);

  if (l.moving) {
    const m = l.moving;
    if (s.moves === 'bars') {
      const bars = s.bars(t);
      const each = m.w / BARS;
      const wide = each * 0.62;
      for (let i = 0; i < BARS; i++) {
        const h = Math.max(wide * 0.5, (bars?.[i] ?? 0) * m.h);
        round(ctx, m.x + i * each + (each - wide) / 2, m.y + m.h - h, wide, h, wide * 0.25);
        ctx.fill();
      }
    } else {
      const n = s.wave.length;
      const each = m.w / n;
      const wide = each * 0.58;
      const at = (t / Math.max(0.001, s.length)) * n;
      for (let i = 0; i < n; i++) {
        const h = Math.max(wide, s.wave[i] * m.h);
        ctx.globalAlpha = 0.34 + 0.66 * Math.min(1, Math.max(0, at - i));
        round(ctx, m.x + i * each + (each - wide) / 2, m.y + (m.h - h) / 2, wide, h, wide / 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }
  ctx.restore();
}
