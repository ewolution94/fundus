// F-112 Text from a photo: what goes around Tesseract, with no DOM, so the tests run it in node.
//
// Before: the photo turned as asked, made grey, and a small screenshot scaled up (Tesseract reads
// best with letters some 20–30 px high). After: the text put together from Tesseract's own words,
// paragraph by paragraph and line by line, so the text shown (with its unsure words marked) and the
// text copied are the same; several photos become one text with each name between them.

export type Lang = 'deu' | 'eng' | 'both';

/** Tesseract's language codes for a choice. */
export const langs = (lang: Lang): string[] => (lang === 'both' ? ['deu', 'eng'] : [lang]);

/** Below this a word is shown as unsure (Tesseract's confidence, 0–100). */
export const UNSURE = 65;

/** A photo's longest side under this is scaled up before reading; over the cap, down. */
const SMALL = 1600;
const TARGET = 2000;
const MAX_UP = 3;
const LARGEST = 4000;

/** How much to scale a photo before reading it. */
export function prepScale(width: number, height: number): number {
  const long = Math.max(width, height);
  if (long < SMALL) return Math.min(MAX_UP, TARGET / long);
  if (long > LARGEST) return LARGEST / long;
  return 1;
}

export type Turn = 0 | 90 | 180 | 270;

/** The next quarter turn, clockwise. */
export const turn = (t: Turn): Turn => (((t + 90) % 360) as Turn);

/** The size after turning. */
export const turnedSize = (width: number, height: number, t: Turn) => (t === 90 || t === 270 ? { width: height, height: width } : { width, height });

/** RGBA made grey in place (Rec. 601 luma, as most scanners do). */
export function greyscale(rgba: Uint8ClampedArray): Uint8ClampedArray {
  for (let i = 0; i < rgba.length; i += 4) {
    const y = Math.round(0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]);
    rgba[i] = rgba[i + 1] = rgba[i + 2] = y;
  }
  return rgba;
}

/** Otsu's threshold of a grey RGBA image (its red channel): the level that splits ink from ground. */
export function otsu(rgba: ArrayLike<number>): number {
  const hist = new Float64Array(256);
  for (let i = 0; i < rgba.length; i += 4) hist[rgba[i]]++;
  const total = rgba.length / 4;
  let sum = 0;
  for (let v = 0; v < 256; v++) sum += v * hist[v];
  let below = 0;
  let sumBelow = 0;
  let best = 0;
  let at = 128;
  for (let v = 0; v < 256; v++) {
    below += hist[v];
    if (!below) continue;
    const above = total - below;
    if (!above) break;
    sumBelow += v * hist[v];
    const d = sumBelow / below - (sum - sumBelow) / above;
    const between = below * above * d * d;
    if (between > best) {
      best = between;
      at = v + 1;
    }
  }
  return at;
}

/**
 * Light text on a dark ground (a dark-mode screenshot, a coloured title bar, a button) turned into
 * dark text on light, which is what Tesseract reads; dark text on light is left alone. In place, on
 * grey RGBA. Split at Otsu's level into dark and light shapes: a ground is a big dark shape that
 * fills most of its box and holds three letters or more; its letters are the small light shapes that
 * touch only that ground and are narrow beside it; the dark counters inside those letters (the hole of an o) go with them. Those are inverted, nothing
 * else: a page of dark text keeps its letters, a paper on a dark table stays as it is (too big to be
 * a letter). Returns the pixels it turned.
 */
export function darkGrounds(rgba: Uint8ClampedArray, width: number, height: number): number {
  const n = width * height;
  if (!n) return 0;
  const t = otsu(rgba);
  const dark = new Uint8Array(n);
  for (let i = 0; i < n; i++) dark[i] = rgba[i * 4] < t ? 1 : 0;
  // Every shape (4-connected), with its size, box and the one shape of the other kind it touches.
  const label = new Int32Array(n).fill(-1);
  const stack = new Int32Array(n);
  const area: number[] = [];
  const box: number[] = []; // x0, y0, x1, y1 per shape
  const isDark: boolean[] = [];
  for (let start = 0; start < n; start++) {
    if (label[start] !== -1) continue;
    const id = area.length;
    const d = dark[start];
    let x0 = width;
    let y0 = height;
    let x1 = -1;
    let y1 = -1;
    let count = 0;
    let top = 0;
    stack[top++] = start;
    label[start] = id;
    while (top) {
      const i = stack[--top];
      const x = i % width;
      const y = (i - x) / width;
      count++;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      if (x > 0 && label[i - 1] === -1 && dark[i - 1] === d) (label[i - 1] = id), (stack[top++] = i - 1);
      if (x < width - 1 && label[i + 1] === -1 && dark[i + 1] === d) (label[i + 1] = id), (stack[top++] = i + 1);
      if (y > 0 && label[i - width] === -1 && dark[i - width] === d) (label[i - width] = id), (stack[top++] = i - width);
      if (y < height - 1 && label[i + width] === -1 && dark[i + width] === d) (label[i + width] = id), (stack[top++] = i + width);
    }
    area.push(count);
    box.push(x0, y0, x1, y1);
    isDark.push(d === 1);
  }
  const shapes = area.length;
  // -1: touches nothing yet; -2: touches more than one shape (or the image's edge).
  const next = new Int32Array(shapes).fill(-1);
  const meet = (a: number, b: number) => {
    if (next[a] === -1) next[a] = b;
    else if (next[a] !== b) next[a] = -2;
  };
  const edge = (s: number) => box[s * 4] === 0 || box[s * 4 + 1] === 0 || box[s * 4 + 2] === width - 1 || box[s * 4 + 3] === height - 1;
  for (let s = 0; s < shapes; s++) if (edge(s)) next[s] = -2;
  const sweep = (see: (a: number, b: number) => void) => {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        const a = label[i];
        if (x < width - 1 && label[i + 1] !== a) see(a, label[i + 1]), see(label[i + 1], a);
        if (y < height - 1 && label[i + width] !== a) see(a, label[i + width]), see(label[i + width], a);
      }
    }
  };
  sweep(meet);
  // A light shape's own counters (dark shapes touching only it) don't count as its neighbours: an o
  // touches its ground and its hole, and is still a letter on that ground.
  const outer = new Int32Array(shapes).fill(-1);
  for (let s = 0; s < shapes; s++) if (edge(s)) outer[s] = -2;
  sweep((a, b) => {
    if (isDark[a] || next[b] === a) return;
    if (outer[a] === -1) outer[a] = b;
    else if (outer[a] !== b) outer[a] = -2;
  });
  const boxArea = (s: number) => (box[s * 4 + 2] - box[s * 4] + 1) * (box[s * 4 + 3] - box[s * 4 + 1] + 1);
  const turned = new Uint8Array(shapes);
  // A ground: big (a hundredth of the picture at least), solid (most of its box), with three letters
  // or more in it (a bold dark O on a page has one hole, a B two).
  const ground = (s: number) => isDark[s] && area[s] >= n / 100 && area[s] >= boxArea(s) / 2;
  // A letter: light, touching one ground only, narrow beside it (a third of its width at most) and
  // small (a 25th of the picture at most: a paper on a table is bigger).
  const letterOf = (s: number) => {
    const g = outer[s];
    if (isDark[s] || g < 0 || !ground(g)) return -1;
    if ((box[s * 4 + 2] - box[s * 4] + 1) * 3 > box[g * 4 + 2] - box[g * 4] + 1 || area[s] > n / 25) return -1;
    return g;
  };
  const letters = new Int32Array(shapes);
  for (let s = 0; s < shapes; s++) {
    const g = letterOf(s);
    if (g >= 0) letters[g]++;
  }
  for (let s = 0; s < shapes; s++) if (letters[s] >= 3) turned[s] = 1;
  for (let s = 0; s < shapes; s++) {
    const g = letterOf(s);
    if (g >= 0 && turned[g] === 1) turned[s] = 2;
  }
  // The letters' counters.
  for (let s = 0; s < shapes; s++) if (isDark[s] && !turned[s] && next[s] >= 0 && turned[next[s]] === 2) turned[s] = 3;
  let count = 0;
  for (let i = 0; i < n; i++) {
    if (!turned[label[i]]) continue;
    const v = 255 - rgba[i * 4];
    rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = v;
    count++;
  }
  return count;
}

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** What the tool keeps of Tesseract's answer (its blocks → paragraphs → lines → words). */
export interface Word {
  text: string;
  confidence: number;
  bbox: Box;
}
export interface Line {
  words: Word[];
  bbox: Box;
}
export interface Paragraph {
  lines: Line[];
}

/** Tesseract's blocks, trimmed to what's used (works on its result as it comes). */
export function paragraphsOf(blocks: { paragraphs: { lines: { words: { text: string; confidence: number; bbox: Box }[]; bbox: Box }[] }[] }[] | null | undefined): Paragraph[] {
  const out: Paragraph[] = [];
  for (const block of blocks ?? []) {
    for (const p of block.paragraphs ?? []) {
      const lines: Line[] = [];
      for (const l of p.lines ?? []) {
        const words = (l.words ?? []).filter((w) => w.text.trim()).map((w) => ({ text: w.text.trim(), confidence: w.confidence, bbox: { ...w.bbox } }));
        if (words.length) lines.push({ words, bbox: { ...l.bbox } });
      }
      if (lines.length) out.push({ lines });
    }
  }
  return out;
}

/** A piece of the shown text: a word (sure or not) or what's between words. */
export interface Piece {
  text: string;
  unsure?: boolean;
}

/** One photo's text as pieces: words with spaces, lines with breaks, paragraphs with a blank line. */
export function pieces(paragraphs: Paragraph[], unsure = UNSURE): Piece[] {
  const out: Piece[] = [];
  paragraphs.forEach((p, pi) => {
    if (pi) out.push({ text: '\n\n' });
    p.lines.forEach((l, li) => {
      if (li) out.push({ text: '\n' });
      l.words.forEach((w, wi) => {
        if (wi) out.push({ text: ' ' });
        out.push(w.confidence < unsure ? { text: w.text, unsure: true } : { text: w.text });
      });
    });
  });
  return out;
}

export const plain = (list: Piece[]) => list.map((p) => p.text).join('');

/** What goes between two photos' texts. */
export const separator = (name: string) => `\n\n--- ${name} ---\n\n`;

/** Several photos' pieces as one text: each after a line with its name, when there's more than one. */
export function joined(pages: { name: string; pieces: Piece[] }[]): Piece[] {
  if (pages.length === 1) return pages[0].pieces;
  const out: Piece[] = [];
  pages.forEach((page, i) => {
    out.push({ text: i ? separator(page.name) : `--- ${page.name} ---\n\n` });
    out.push(...page.pieces);
  });
  return out;
}

/** How many words are unsure, and of how many. */
export function unsureCount(paragraphs: Paragraph[], unsure = UNSURE): { unsure: number; words: number } {
  let n = 0;
  let all = 0;
  for (const p of paragraphs) for (const l of p.lines) for (const w of l.words) {
    all++;
    if (w.confidence < unsure) n++;
  }
  return { unsure: n, words: all };
}
