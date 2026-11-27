/**
 * A PDF page drawn large for the lightbox (src/lib/lightbox.svelte.ts), the PDF tools' Enlarge: drawn
 * only when it's shown, its longest side 2000 px (an A4 page at about 170 dpi, enough to read the
 * small print), turned as the tool shows it. Used by every PDF tool: the pages as they came in
 * (`pagePieces`), or as the tool made them (`resultPieces`). A document closed meanwhile makes a
 * draw throw, which the lightbox says as "Couldn’t show this one".
 */

import type { PDFDocumentProxy } from 'pdfjs-dist';
import { openPdf, renderPage } from '../../lib/pdf.ts';
import { closePdf } from '../../lib/pdfpages.ts';
import type { Piece } from '../../lib/lightbox.svelte.ts';

export const LONGEST = 2000;

export async function pageLarge(doc: PDFDocumentProxy, index: number, turn = 0): Promise<HTMLCanvasElement> {
  turn = ((turn % 360) + 360) % 360;
  const page = await doc.getPage(index + 1);
  try {
    const size = page.getViewport({ scale: 1, rotation: (page.rotate + turn) % 360 });
    // A hair over: the canvas takes the floor of the size, and 2000 / 842 × 842 can come out 1999.99.
    return await renderPage(page, (LONGEST + 0.25) / Math.max(size.width, size.height), turn);
  } finally {
    page.cleanup();
  }
}

/** A set of pages for Enlarge: `pages` names each by its index in `doc` (and an extra turn). */
export const pagePieces = (doc: PDFDocumentProxy, pages: { index: number; turn?: number; label: string }[]): Piece[] =>
  pages.map((p) => ({ source: () => pageLarge(doc, p.index, p.turn ?? 0), label: p.label }));

/** The PDF a tool made, opened for its pages in the lightbox: one at a time, closed when the next
 *  one is asked for (a tool's result changes with every option). */
let held: { blob: Blob; doc: Promise<PDFDocumentProxy> } | null = null;

function opened(blob: Blob): Promise<PDFDocumentProxy> {
  if (held?.blob === blob) return held.doc;
  const before = held;
  held = { blob, doc: blob.arrayBuffer().then((b) => openPdf(new Uint8Array(b))) };
  before?.doc.then(closePdf, () => undefined);
  return held.doc;
}

/** A made PDF's pages for Enlarge, each drawn when it's shown. */
export const resultPieces = (blob: Blob, count: number, label: (i: number) => string): Piece[] =>
  Array.from({ length: count }, (_, i) => ({ source: async () => pageLarge(await opened(blob), i), label: label(i) }));
