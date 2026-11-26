// Writes the sheets with pdf-lib: every page goes in as itself (embedded, its text and drawings kept,
// never a picture), scaled into its cell, turned as it shows. No DOM: tested in node.

import type { PDFDocument as Doc } from 'pdf-lib';
import { sidesFor, sheetSize, cells, fitInto, placePage, marks, quarter, type Mode, type Paper } from './booklet.ts';

export interface Options {
  mode: Mode;
  paper: Paper;
  lastOnBack: boolean;
  marks: boolean;
}

export async function writeBooklet(source: Doc, o: Options): Promise<Uint8Array> {
  const { PDFDocument, degrees, rgb } = await import('pdf-lib');
  const out = await PDFDocument.create();
  const pages = source.getPages();
  const boxes = pages.map((p) => p.getCropBox());
  const embedded = await out.embedPages(
    pages,
    boxes.map((b) => ({ left: b.x, bottom: b.y, right: b.x + b.width, top: b.y + b.height })),
  );
  const size = sheetSize(o.mode, o.paper);
  const grid = cells(o.mode, o.paper);
  const lines = o.marks ? marks(o.mode, o.paper) : [];
  for (const side of sidesFor(o.mode, pages.length, o.lastOnBack)) {
    const sheet = out.addPage(size);
    side.forEach((n, k) => {
      if (!n) return;
      const box = boxes[n - 1];
      const turn = quarter(pages[n - 1].getRotation().angle);
      const shown = turn % 180 ? [box.height, box.width] : [box.width, box.height];
      const fitted = fitInto(grid[k], shown[0], shown[1]);
      const at = placePage(fitted, box.width, box.height, turn);
      sheet.drawPage(embedded[n - 1], { x: at.x, y: at.y, width: at.width, height: at.height, rotate: degrees(at.rotate) });
    });
    for (const m of lines)
      sheet.drawLine({ start: { x: m.x1, y: m.y1 }, end: { x: m.x2, y: m.y2 }, thickness: 0.5, color: rgb(0, 0, 0), dashArray: m.fold ? [2, 2] : undefined });
  }
  const title = source.getTitle();
  if (title) out.setTitle(title);
  return out.save();
}
