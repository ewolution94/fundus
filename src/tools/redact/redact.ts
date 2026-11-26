// Redact a PDF's search: a page's text as pdf.js gives it (runs of text, each with its matrix), joined
// to be searched as people type ("DE89370400440532013000" finds "DE89 3704 0044 0532 0130 00", "erika
// müller" finds "Erika Müller"), and each find turned into boxes on the page as shown. Plain TypeScript
// with erasable types, tested as it is.

/** A run of text from pdf.js's getTextContent(), with its font's ascent and descent (in font sizes). */
export interface Run {
  str: string;
  /** Text space to the page's user space: [a, b, c, d, e, f]; (e, f) is the baseline's start. */
  transform: number[];
  /** Along the text, in user space. */
  width: number;
  /** The font size in user space. */
  height: number;
  hasEOL: boolean;
  ascent?: number;
  descent?: number;
  fontFamily?: string;
}

/** A box on the page as shown (turned), in fractions of its width and height, from the top left. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A page's text in one string, each character knowing which run it came from (-1: a line break). */
export interface Joined {
  text: string;
  at: { run: number; i: number }[];
}

export function joinRuns(runs: Run[]): Joined {
  let text = '';
  const at: Joined['at'] = [];
  runs.forEach((r, run) => {
    [...r.str].forEach((ch, i) => {
      text += ch;
      at.push({ run, i });
    });
    if (r.hasEOL) {
      text += '\n';
      at.push({ run: -1, i: 0 });
    }
  });
  return { text, at };
}

/** One character as searched: lower case, without its accent (é → e). Always one character back. */
export function fold(ch: string): string {
  const base = ch.normalize('NFKD').replace(/[̀-ͯ]/g, '');
  return ([...base][0] ?? ch).toLowerCase();
}

const WORD = /[\p{L}\p{N}]/u;
const SPACE = /\s/u;

/** Where `query` is in the page's text, spaces and case set aside: [from, to) in `joined.text`. */
export function findAll(joined: Joined, query: string, wholeWord: boolean): { from: number; to: number }[] {
  const chars = [...joined.text];
  const q = [...query].filter((c) => !SPACE.test(c)).map(fold).join('');
  if (!q) return [];
  // The text without its spaces, and where each of its characters is in the whole.
  const idx: number[] = [];
  let compact = '';
  chars.forEach((c, k) => {
    if (SPACE.test(c)) return;
    idx.push(k);
    compact += fold(c);
  });
  const out: { from: number; to: number }[] = [];
  for (let start = compact.indexOf(q); start > -1; start = compact.indexOf(q, start + 1)) {
    const from = idx[start];
    const to = idx[start + q.length - 1] + 1;
    if (wholeWord && ((from > 0 && WORD.test(chars[from - 1])) || (to < chars.length && WORD.test(chars[to])))) continue;
    // Matches don't overlap: the next one starts after this one.
    if (out.length && from < out[out.length - 1].to) continue;
    out.push({ from, to });
  }
  return out;
}

/** The runs a find covers, each with the characters of it inside the find: [from, to). */
export function pieces(joined: Joined, from: number, to: number): { run: number; from: number; to: number }[] {
  const out: { run: number; from: number; to: number }[] = [];
  for (let k = from; k < to; k++) {
    const { run, i } = joined.at[k];
    if (run < 0) continue;
    const last = out[out.length - 1];
    if (last && last.run === run && last.to === i) last.to = i + 1;
    else out.push({ run, from: i, to: i + 1 });
  }
  return out;
}

/** A few words either side of a find, on one line: "…Tenant: Erika Mustermann Address…". */
export function snippet(joined: Joined, from: number, to: number, around = 22): string {
  const chars = [...joined.text];
  const clean = (s: string) => s.replace(/\s+/g, ' ');
  const before = clean(chars.slice(Math.max(0, from - around), from).join('')).trimStart();
  const after = clean(chars.slice(to, to + around).join('')).trimEnd();
  return `${from - around > 0 ? '…' : ''}${before}${clean(chars.slice(from, to).join(''))}${after}${to + around < chars.length ? '…' : ''}`;
}

/** A width of text in any unit (a canvas measures it); the box takes its share of the run's width. */
export type Measure = (text: string, run: Run) => number;

/** Characters all the same width: what's used when there's nothing to measure with. */
export const evenMeasure: Measure = (text) => [...text].length;

/** pdf.js's viewport: user space to the page as shown in points (`transform`), and that page's size. */
export interface Viewport {
  transform: number[];
  width: number;
  height: number;
}

/**
 * The box over characters [from, to) of a run, on the page as shown: from the font's descent to its
 * ascent, a little wider all round, so no stroke of a letter is left outside it.
 */
export function runBox(r: Run, from: number, to: number, vp: Viewport, measure: Measure = evenMeasure): Box | null {
  const [a, b, c, d, e, f] = r.transform;
  const size = r.height || Math.hypot(c, d);
  if (!size || !r.str) return null;
  const chars = [...r.str];
  const whole = measure(r.str, r) || chars.length;
  const s0 = (measure(chars.slice(0, from).join(''), r) / whole) * r.width;
  const s1 = (measure(chars.slice(0, to).join(''), r) / whole) * r.width;
  const along = Math.hypot(a, b) || 1;
  const ux = a / along;
  const uy = b / along;
  // Up the letters: the matrix's second column, or square to the run when it has none.
  const up = Math.hypot(c, d);
  const vx = up ? c / up : -uy;
  const vy = up ? d / up : ux;
  const pad = size * 0.08;
  const ascent = r.ascent ?? 0.9;
  const descent = r.descent ?? -0.22;
  const corners: [number, number][] = [];
  for (const s of [s0 - pad, s1 + pad])
    for (const t of [descent * size - pad, ascent * size + pad]) corners.push([e + ux * s + vx * t, f + uy * s + vy * t]);
  const [m0, m1, m2, m3, m4, m5] = vp.transform;
  const shown = corners.map(([x, y]) => [(m0 * x + m2 * y + m4) / vp.width, (m1 * x + m3 * y + m5) / vp.height]);
  const xs = shown.map((p) => p[0]);
  const ys = shown.map((p) => p[1]);
  return clampBox({ x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) });
}

/** The boxes over a find: one per run it touches (a find across a line break makes two). */
export function findBoxes(runs: Run[], joined: Joined, from: number, to: number, vp: Viewport, measure: Measure = evenMeasure): Box[] {
  return pieces(joined, from, to)
    .map((p) => runBox(runs[p.run], p.from, p.to, vp, measure))
    .filter((b): b is Box => !!b);
}

/** A box kept on the page, never smaller than a sliver. */
export function clampBox(box: Box): Box {
  const x0 = Math.max(0, Math.min(1, box.x));
  const y0 = Math.max(0, Math.min(1, box.y));
  const w = Math.max(0.002, Math.max(0, Math.min(1, box.x + box.w)) - x0);
  const h = Math.max(0.002, Math.max(0, Math.min(1, box.y + box.h)) - y0);
  return { x: Math.min(x0, 1 - w), y: Math.min(y0, 1 - h), w, h };
}

/** The box a drag from (x0, y0) to (x1, y1) draws, whichever way it went. */
export function dragBox(x0: number, y0: number, x1: number, y1: number): Box {
  return clampBox({ x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) });
}

/** A box moved by (dx, dy), kept whole on the page. */
export function moveBox(box: Box, dx: number, dy: number): Box {
  return { ...box, x: Math.max(0, Math.min(1 - box.w, box.x + dx)), y: Math.max(0, Math.min(1 - box.h, box.y + dy)) };
}

/** A box's bottom-right corner moved by (dx, dy), never past the page or smaller than `min`. */
export function resizeBox(box: Box, dx: number, dy: number, min = 0.01): Box {
  return { ...box, w: Math.max(min, Math.min(1 - box.x, box.w + dx)), h: Math.max(min, Math.min(1 - box.y, box.h + dy)) };
}

/** The resolutions offered for a rebuilt page, in dots per inch. */
export const DPIS = [150, 200, 300] as const;
export type Dpi = (typeof DPIS)[number];

/**
 * A box on a page drawn `width` × `height` pixels: whole pixels, rounded outwards, so the black covers
 * every pixel the box touches.
 */
export function pixelBox(box: Box, width: number, height: number): { x: number; y: number; w: number; h: number } {
  const x0 = Math.max(0, Math.floor(box.x * width));
  const y0 = Math.max(0, Math.floor(box.y * height));
  const x1 = Math.min(width, Math.ceil((box.x + box.w) * width));
  const y1 = Math.min(height, Math.ceil((box.y + box.h) * height));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
