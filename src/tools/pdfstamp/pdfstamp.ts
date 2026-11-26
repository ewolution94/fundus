// Stamp a PDF's sums: what goes on each page (its number, a stamp, a line), where on the page as it's
// shown, and where that is in the PDF's own coordinates, turned so it stands upright on a turned page.
// Plain TypeScript with erasable types, tested as it is.
//
// Everything is laid out first on the page as shown, in points from its top left (y down), with the
// angle counter-clockwise as the eye sees it; `toPdf` from Sign a PDF then maps it into the page.

import { toPdf, quarter, type View } from '../sign/sign.ts';

export type Spot = 'tl' | 'tc' | 'tr' | 'bl' | 'bc' | 'br';
export const SPOTS: Spot[] = ['tl', 'tc', 'tr', 'bl', 'bc', 'br'];
export type NumberFormat = 'n' | 'of' | 'page';
export type StampKind = 'copy' | 'draft' | 'confidential' | 'own';
export type StampPlace = 'across' | 'corner';
export type Ink = 'black' | 'grey' | 'red';

/** The stamp's colours, as pdf-lib's rgb() takes them. */
export const INKS: Record<Ink, [number, number, number]> = {
  black: [0, 0, 0],
  grey: [0.45, 0.45, 0.45],
  red: [0.78, 0.07, 0.09],
};

/** The words a stamp offers, in the page's language. */
export const STAMPS: Record<Exclude<StampKind, 'own'>, { en: string; de: string }> = {
  copy: { en: 'COPY', de: 'KOPIE' },
  draft: { en: 'DRAFT', de: 'ENTWURF' },
  confidential: { en: 'CONFIDENTIAL', de: 'VERTRAULICH' },
};

export const OPACITIES = [20, 40, 70, 100] as const;

export const mm = (n: number) => (n / 25.4) * 72;
/** How far the numbers and the line keep from the paper's edge: clear of a printer's white rim. */
export const MARGIN = mm(10);
export const NUMBER_SIZE = 10;
export const LINE_SIZE = 9;
/** Helvetica's capital height and descent, in font sizes. */
export const CAP = 0.718;

// ── Text Helvetica can write ────────────────────────────────────────────────────────────────────

/** WinAnsi beyond Latin-1: the characters Windows-1252 puts at 0x80–0x9F. */
const EXTRA = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';

export function canWrite(ch: string): boolean {
  const c = ch.codePointAt(0)!;
  return (c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff) || EXTRA.includes(ch);
}

/**
 * A text the PDF's standard font (Helvetica, WinAnsi) can write: tabs and breaks become spaces, a
 * letter it lacks becomes its plain letter where it has one (ő → o, ș → s), the rest is left out and
 * named in `dropped`, without the gap it leaves.
 */
export function writable(text: string): { text: string; dropped: string[] } {
  const dropped: string[] = [];
  let out = '';
  for (const ch of text.replace(/[\t\r\n]+/g, ' ')) {
    if (canWrite(ch)) out += ch;
    else {
      const base = ch.normalize('NFKD').replace(/[̀-ͯ]/g, '');
      if (base && [...base].every(canWrite)) out += base;
      else if (!dropped.includes(ch)) dropped.push(ch);
    }
  }
  // What was left out leaves no gap: "Contract → v2" is "Contract v2".
  return { text: dropped.length ? out.replace(/ {2,}/g, ' ') : out, dropped };
}

// ── The page numbers ────────────────────────────────────────────────────────────────────────────

export interface Numbers {
  on: boolean;
  spot: Spot;
  format: NumberFormat;
  /** The number the first page counts as. */
  start: number;
  /** The first page gets none (it still counts). */
  skipFirst: boolean;
}

/** "3", "3 / 9", "Page 3 of 9": `total` is the last page's number. */
export function numberText(n: number, total: number, format: NumberFormat, word: { page: string; of: string }): string {
  if (format === 'n') return String(n);
  if (format === 'of') return `${n} / ${total}`;
  return `${word.page} ${n} ${word.of} ${total}`;
}

/** The number on page `index` (from 0), or null for none. */
export function numberFor(index: number, count: number, o: Numbers, word: { page: string; of: string }): string | null {
  if (!o.on || (o.skipFirst && index === 0)) return null;
  return numberText(o.start + index, o.start + count - 1, o.format, word);
}

// ── Laying out a page ───────────────────────────────────────────────────────────────────────────

export interface Stamp {
  on: boolean;
  text: string;
  place: StampPlace;
  /** 0–100. */
  opacity: number;
  ink: Ink;
}

export interface Line {
  on: boolean;
  text: string;
  spot: Spot;
}

/** A run of text on the page as shown: its baseline's start (y down), its angle counter-clockwise. */
export interface TextOp {
  text: string;
  x: number;
  y: number;
  size: number;
  angle: number;
  bold: boolean;
  ink: Ink;
  opacity: number;
}

/** A frame on the page as shown, from its top left. */
export interface BoxOp {
  x: number;
  y: number;
  w: number;
  h: number;
  thickness: number;
  ink: Ink;
  opacity: number;
}

export interface PageOps {
  texts: TextOp[];
  boxes: BoxOp[];
}

/** A text's width at a size, in points (pdf-lib's Helvetica or Helvetica-Bold). */
export type Measure = (text: string, size: number, bold: boolean) => number;

/** Where a run of `width` points starts in a spot, on a page `W` × `H` as shown. */
export function spotAt(spot: Spot, width: number, size: number, W: number, H: number): { x: number; y: number } {
  const x = spot[1] === 'l' ? MARGIN : spot[1] === 'c' ? (W - width) / 2 : W - MARGIN - width;
  const y = spot[0] === 't' ? MARGIN + size * CAP : H - MARGIN;
  return { x, y };
}

/**
 * What goes on one page, `W` × `H` points as shown. The line and the number in the same spot share it:
 * "Contract · 3 / 9".
 */
export function layoutPage(W: number, H: number, number: string | null, stamp: Stamp, line: Line, numberSpot: Spot, measure: Measure): PageOps {
  const texts: TextOp[] = [];
  const boxes: BoxOp[] = [];
  const lineText = line.on ? line.text.trim() : '';
  const bySpot = new Map<Spot, { text: string; size: number }>();
  if (lineText) bySpot.set(line.spot, { text: lineText, size: LINE_SIZE });
  if (number) {
    const there = bySpot.get(numberSpot);
    bySpot.set(numberSpot, there ? { text: `${there.text}  ·  ${number}`, size: there.size } : { text: number, size: NUMBER_SIZE });
  }
  for (const [spot, run] of bySpot) {
    const at = spotAt(spot, measure(run.text, run.size, false), run.size, W, H);
    texts.push({ text: run.text, x: at.x, y: at.y, size: run.size, angle: 0, bold: false, ink: 'black', opacity: 1 });
  }
  const word = stamp.on ? stamp.text.trim() : '';
  if (word) {
    const opacity = Math.max(0.05, Math.min(1, stamp.opacity / 100));
    if (stamp.place === 'across') {
      // Corner to corner, bottom left to top right, about three quarters of the way, never taller
      // than a fifth of the page.
      const angle = Math.atan2(H, W);
      const diag = Math.hypot(W, H);
      const per = measure(word, 1, true);
      const size = Math.min((0.72 * diag) / per, Math.min(W, H) / 5 / CAP);
      const tw = per * size;
      const cap = CAP * size;
      const ux = Math.cos(angle);
      const uy = -Math.sin(angle);
      // From the centre back half the width along the text, and down half the capitals across it.
      const x = W / 2 - (ux * tw) / 2 + (Math.sin(angle) * cap) / 2;
      const y = H / 2 - (uy * tw) / 2 + (Math.cos(angle) * cap) / 2;
      texts.push({ text: word, x, y, size, angle: (angle * 180) / Math.PI, bold: true, ink: stamp.ink, opacity });
    } else {
      // A rubber stamp in the top right corner: the word in a frame.
      const size = 18;
      const pad = 7;
      const tw = measure(word, size, true);
      const w = Math.min(W - 2 * MARGIN, tw + 2 * pad);
      const h = CAP * size + 2 * pad;
      const x = W - MARGIN - w;
      const y = MARGIN;
      boxes.push({ x, y, w, h, thickness: 2, ink: stamp.ink, opacity });
      texts.push({ text: word, x: x + pad, y: y + pad + CAP * size, size, angle: 0, bold: true, ink: stamp.ink, opacity });
    }
  }
  return { texts, boxes };
}

// ── Into the PDF ────────────────────────────────────────────────────────────────────────────────

/** A page's visible area (its crop box) and its turn, and its size as shown. */
export interface Shown {
  view: View;
  rotation: number;
}

export function shownSize(s: Shown): { width: number; height: number } {
  const w = s.view[2] - s.view[0];
  const h = s.view[3] - s.view[1];
  return quarter(s.rotation) % 180 ? { width: h, height: w } : { width: w, height: h };
}

/** A run of text where pdf-lib's drawText puts it: its start in PDF points and its turn. */
export function textInPdf(op: TextOp, s: Shown): { x: number; y: number; rotate: number } {
  const { width, height } = shownSize(s);
  const at = toPdf(op.x / width, op.y / height, s.view, s.rotation);
  return { x: at.x, y: at.y, rotate: op.angle + quarter(s.rotation) };
}

/** A frame where pdf-lib's drawRectangle puts it: its bottom-left corner as shown, turned with the page. */
export function boxInPdf(op: BoxOp, s: Shown): { x: number; y: number; width: number; height: number; rotate: number } {
  const { width, height } = shownSize(s);
  const at = toPdf(op.x / width, (op.y + op.h) / height, s.view, s.rotation);
  return { x: at.x, y: at.y, width: op.w, height: op.h, rotate: quarter(s.rotation) };
}
