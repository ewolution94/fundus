// Puts the redacted PDF together with pdf-lib: a page with a box is the picture of it with the boxes
// burned in (made in the page, Tool.svelte), a page without one is copied as it is. The new file starts
// empty, so nothing of the old one comes along but those pages: no title, author or dates, no XMP, no
// bookmarks, no attachments, no form. No DOM: tested in node.

import type { PDFDocument as Doc } from 'pdf-lib';

/** A page of the result: the source's page `index` as it is, or a JPEG of it `width` × `height` points. */
export type Part = { keep: number } | { jpg: Uint8Array; width: number; height: number };

export async function assemble(source: Doc, parts: Part[]): Promise<Uint8Array> {
  const { PDFDocument, PDFName } = await import('pdf-lib');
  // No Info dictionary at all: pdf-lib would write its own name and dates into one otherwise.
  const out = await PDFDocument.create({ updateMetadata: false });
  const kept = parts.flatMap((p) => ('keep' in p ? [p.keep] : []));
  const copies = kept.length ? await out.copyPages(source, kept) : [];
  let next = 0;
  for (const part of parts) {
    if ('keep' in part) {
      const page = copies[next++];
      // A page can carry metadata of its own; it goes too.
      for (const key of ['Metadata', 'PieceInfo', 'Thumb']) page.node.delete(PDFName.of(key));
      out.addPage(page);
    } else {
      const page = out.addPage([part.width, part.height]);
      const image = await out.embedJpg(part.jpg);
      page.drawImage(image, { x: 0, y: 0, width: part.width, height: part.height });
    }
  }
  return out.save();
}
