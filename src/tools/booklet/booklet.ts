// Booklet's sums: which page goes on which side of which sheet, where on it, and turned how. Plain
// TypeScript with erasable types, tested as it is. Sizes are PDF points (1/72 in), origin at the
// sheet's bottom left.
//
// - A booklet (saddle stitch): the pages padded with blanks to a multiple of four, two to a side of a
//   landscape sheet, printed on both sides and flipped on the short edge. Folded in the middle and
//   stapled on the fold, the stack reads in order. With eight pages the sides are 8|1, 2|7, 6|3, 4|5.
// - 2 per sheet: two pages side by side on a landscape sheet, in reading order.
// - 4 per sheet: four pages in a 2 × 2 grid on an upright sheet, in reading order.

export type Mode = 'booklet' | 'two' | 'four';
export type Paper = 'a4' | 'letter';

/** Upright width and height in points. */
export const PAPER: Record<Paper, [number, number]> = {
  a4: [595.28, 841.89],
  letter: [612, 792],
};

/** A side of a sheet: its cells' page numbers from 1, in the order of `cells()`; 0 is a blank. */
export type Side = number[];

/**
 * The sides of a saddle-stitched booklet of `n` pages, front then back for each sheet: [left, right].
 * With `lastOnBack` the last page stays the back cover and the blanks go in before it.
 */
export function bookletSides(n: number, lastOnBack = false): Side[] {
  if (n < 1) return [];
  const total = Math.ceil(n / 4) * 4;
  // Which page each place in the booklet holds (place 1 is the front cover, place `total` the back).
  const at = (place: number) => {
    if (lastOnBack && n > 1 && total > n) {
      if (place === total) return n;
      return place < n ? place : 0;
    }
    return place <= n ? place : 0;
  };
  const sides: Side[] = [];
  for (let i = 0; i < total / 4; i++) {
    sides.push([at(total - 2 * i), at(2 * i + 1)]);
    sides.push([at(2 * i + 2), at(total - 2 * i - 1)]);
  }
  return sides;
}

/** `per` pages to a side, in reading order; the last side filled up with blanks. */
export function nUpSides(n: number, per: number): Side[] {
  const sides: Side[] = [];
  for (let first = 1; first <= n; first += per) sides.push(Array.from({ length: per }, (_, k) => (first + k <= n ? first + k : 0)));
  return sides;
}

export function sidesFor(mode: Mode, n: number, lastOnBack = false): Side[] {
  if (mode === 'booklet') return bookletSides(n, lastOnBack);
  return nUpSides(n, mode === 'two' ? 2 : 4);
}

/** The sheet's width and height: landscape for two to a side, upright for four. */
export function sheetSize(mode: Mode, paper: Paper): [number, number] {
  const [w, h] = PAPER[paper];
  return mode === 'four' ? [w, h] : [h, w];
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The cells of a side, in the order a Side lists its pages: left then right, or rows top down. */
export function cells(mode: Mode, paper: Paper): Box[] {
  const [W, H] = sheetSize(mode, paper);
  if (mode !== 'four') return [{ x: 0, y: 0, w: W / 2, h: H }, { x: W / 2, y: 0, w: W / 2, h: H }];
  return [
    { x: 0, y: H / 2, w: W / 2, h: H / 2 },
    { x: W / 2, y: H / 2, w: W / 2, h: H / 2 },
    { x: 0, y: 0, w: W / 2, h: H / 2 },
    { x: W / 2, y: 0, w: W / 2, h: H / 2 },
  ];
}

/** A page of `w` × `h` (as shown) fitted inside a cell, centred, up or down. */
export function fitInto(cell: Box, w: number, h: number): Box & { scale: number } {
  const scale = Math.min(cell.w / w, cell.h / h);
  const fw = w * scale;
  const fh = h * scale;
  return { x: cell.x + (cell.w - fw) / 2, y: cell.y + (cell.h - fh) / 2, w: fw, h: fh, scale };
}

/** Degrees into 0, 90, 180 or 270. */
export const quarter = (deg: number) => ((Math.round(deg / 90) * 90) % 360 + 360) % 360;

/**
 * How pdf-lib's drawPage puts an embedded page (which ignores its /Rotate) so that it shows as the
 * page does, turned, filling `box` (the page as shown). `w` and `h` are the page's own size before
 * its turn, in points. drawPage turns counter-clockwise about (x, y); a page's /Rotate is clockwise.
 */
export function placePage(box: Box, w: number, h: number, rotation: number): { x: number; y: number; width: number; height: number; rotate: number } {
  const r = quarter(rotation);
  const side = r % 180 !== 0;
  const scale = side ? box.w / h : box.w / w;
  const width = w * scale;
  const height = h * scale;
  switch (r) {
    case 90:
      return { x: box.x, y: box.y + width, width, height, rotate: -90 };
    case 180:
      return { x: box.x + width, y: box.y + height, width, height, rotate: -180 };
    case 270:
      return { x: box.x + height, y: box.y, width, height, rotate: -270 };
    default:
      return { x: box.x, y: box.y, width, height, rotate: 0 };
  }
}

/** A mark's line from (x1, y1) to (x2, y2), and whether it's dashed (a fold) or solid (a cut). */
export interface MarkLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  fold: boolean;
}

export const mm = (n: number) => (n / 25.4) * 72;

/**
 * Fold and cut marks at the edges of a side, from 3 to 10 mm in (a printer leaves about 4 mm white):
 * a booklet's fold down the middle, the cut between two pages, or the cross between four.
 */
export function marks(mode: Mode, paper: Paper): MarkLine[] {
  const [W, H] = sheetSize(mode, paper);
  const a = mm(3);
  const b = mm(10);
  const fold = mode === 'booklet';
  const out: MarkLine[] = [
    { x1: W / 2, y1: H - a, x2: W / 2, y2: H - b, fold },
    { x1: W / 2, y1: a, x2: W / 2, y2: b, fold },
  ];
  if (mode === 'four') out.push({ x1: a, y1: H / 2, x2: b, y2: H / 2, fold }, { x1: W - a, y1: H / 2, x2: W - b, y2: H / 2, fold });
  return out;
}

/** How many blank pages the layout adds, and how many sheets of paper it takes. */
export function counts(mode: Mode, n: number, lastOnBack = false): { sides: number; sheets: number; blanks: number } {
  const sides = sidesFor(mode, n, lastOnBack);
  const blanks = sides.reduce((sum, s) => sum + s.filter((p) => p === 0).length, 0);
  return { sides: sides.length, sheets: mode === 'booklet' ? sides.length / 2 : sides.length, blanks };
}

export const SUFFIX: Record<Mode, string> = { booklet: 'booklet', two: '2-up', four: '4-up' };
