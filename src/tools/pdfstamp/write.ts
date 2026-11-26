// Writes the numbers, the stamp and the line into the PDF with pdf-lib, in its standard Helvetica;
// everything else in the file stays as it was. No DOM: tested in node.

import { layoutPage, numberFor, textInPdf, boxInPdf, shownSize, INKS, type Numbers, type Stamp, type Line, type Measure, type PageOps, type Shown } from './pdfstamp.ts';

export interface Plan {
  numbers: Numbers;
  stamp: Stamp;
  line: Line;
  /** "Page" and "of", in the page's language. */
  word: { page: string; of: string };
}

/** A Helvetica measure from pdf-lib, for laying out without a PDF (the preview). */
export async function helvetica(): Promise<Measure> {
  const { PDFDocument, StandardFonts } = await import('pdf-lib');
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  return (text, size, isBold) => (isBold ? bold : regular).widthOfTextAtSize(text, size);
}

/** Every page's visible area and turn, as pdf-lib reads them. */
export function shownOf(pages: { getCropBox(): { x: number; y: number; width: number; height: number }; getRotation(): { angle: number } }[]): Shown[] {
  return pages.map((p) => {
    const b = p.getCropBox();
    return { view: [b.x, b.y, b.x + b.width, b.y + b.height], rotation: p.getRotation().angle };
  });
}

/** What goes on each page, laid out on the page as shown. */
export function planPages(shown: Shown[], plan: Plan, measure: Measure, sizeOf: (s: Shown) => { width: number; height: number }): PageOps[] {
  return shown.map((s, i) => {
    const { width, height } = sizeOf(s);
    return layoutPage(width, height, numberFor(i, shown.length, plan.numbers, plan.word), plan.stamp, plan.line, plan.numbers.spot, measure);
  });
}

export async function stampPdf(bytes: Uint8Array, plan: Plan): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, degrees, rgb } = await import('pdf-lib');
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const measure: Measure = (text, size, isBold) => (isBold ? bold : regular).widthOfTextAtSize(text, size);
  const pages = doc.getPages();
  const shown = shownOf(pages);
  const ops = planPages(shown, plan, measure, shownSize);
  pages.forEach((page, i) => {
    for (const box of ops[i].boxes) {
      const at = boxInPdf(box, shown[i]);
      page.drawRectangle({ ...at, rotate: degrees(at.rotate), borderColor: rgb(...INKS[box.ink]), borderWidth: box.thickness, borderOpacity: box.opacity });
    }
    for (const t of ops[i].texts) {
      const at = textInPdf(t, shown[i]);
      page.drawText(t.text, { x: at.x, y: at.y, size: t.size, font: t.bold ? bold : regular, color: rgb(...INKS[t.ink]), opacity: t.opacity, rotate: degrees(at.rotate) });
    }
  });
  return doc.save();
}
