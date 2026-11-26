import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookletSides, nUpSides, sidesFor, sheetSize, cells, fitInto, placePage, marks, counts, PAPER } from '../../src/tools/booklet/booklet.ts';

test('eight pages: 8|1 2|7 on the first sheet, 6|3 4|5 on the second', () => {
  assert.deepEqual(bookletSides(8), [
    [8, 1],
    [2, 7],
    [6, 3],
    [4, 5],
  ]);
});

test('every count from 1 to 20 folds into a booklet that reads in order', () => {
  for (let n = 1; n <= 20; n++) {
    const sides = bookletSides(n);
    const total = Math.ceil(n / 4) * 4;
    assert.equal(sides.length, total / 2, `${n}: two sides a sheet, four pages a sheet`);
    const pages = sides.flat().filter(Boolean).sort((a, b) => a - b);
    assert.deepEqual(pages, Array.from({ length: n }, (_, i) => i + 1), `${n}: every page once`);
    assert.equal(sides.flat().filter((p) => p === 0).length, total - n, `${n}: blanks fill it to ${total}`);
    // Sheet s holds places total − 2s | 2s + 1 on its front and 2s + 2 | total − 2s − 1 on its back:
    // folded, place k is the k-th page read. Each place holds its page, or a blank past the last.
    sides.forEach((side, i) => {
      const s = Math.floor(i / 2);
      const places = i % 2 === 0 ? [total - 2 * s, 2 * s + 1] : [2 * s + 2, total - 2 * s - 1];
      assert.equal(places[0] + places[1], total + 1, `${n}: a fold's two places`);
      places.forEach((place, k) => assert.equal(side[k], place <= n ? place : 0, `${n}: side ${i + 1}, ${k ? 'right' : 'left'}`));
    });
  }
});

test('one page, five pages, six pages: the blanks come at the end', () => {
  assert.deepEqual(bookletSides(1), [
    [0, 1],
    [0, 0],
  ]);
  assert.deepEqual(bookletSides(5), [
    [0, 1],
    [2, 0],
    [0, 3],
    [4, 5],
  ]);
  assert.deepEqual(bookletSides(6), [
    [0, 1],
    [2, 0],
    [6, 3],
    [4, 5],
  ]);
  assert.deepEqual(bookletSides(0), []);
});

test('the last page as the back cover: blanks go before it', () => {
  assert.deepEqual(bookletSides(6, true), [
    [6, 1],
    [2, 0],
    [0, 3],
    [4, 5],
  ]);
  assert.deepEqual(bookletSides(8, true), bookletSides(8), 'nothing to move when it fits');
  assert.deepEqual(bookletSides(1, true), bookletSides(1), 'one page is its own front');
  for (let n = 2; n <= 20; n++) {
    const sides = bookletSides(n, true);
    assert.equal(sides[0][0], n, `${n}: the back cover is the first sheet's left`);
    assert.deepEqual(sides.flat().filter(Boolean).sort((a, b) => a - b), Array.from({ length: n }, (_, i) => i + 1));
  }
});

test('2 and 4 per sheet in reading order, the last side filled with blanks', () => {
  assert.deepEqual(nUpSides(5, 2), [
    [1, 2],
    [3, 4],
    [5, 0],
  ]);
  assert.deepEqual(nUpSides(6, 4), [
    [1, 2, 3, 4],
    [5, 6, 0, 0],
  ]);
  assert.deepEqual(sidesFor('two', 2), [[1, 2]]);
  assert.deepEqual(sidesFor('four', 0), []);
  for (let n = 1; n <= 20; n++) {
    assert.deepEqual(nUpSides(n, 2).flat().filter(Boolean), Array.from({ length: n }, (_, i) => i + 1));
    assert.equal(nUpSides(n, 4).length, Math.ceil(n / 4));
  }
});

test('sheets: landscape for two a side, upright for four; Letter as the setting says', () => {
  assert.deepEqual(sheetSize('booklet', 'a4'), [841.89, 595.28]);
  assert.deepEqual(sheetSize('two', 'letter'), [792, 612]);
  assert.deepEqual(sheetSize('four', 'a4'), PAPER.a4);
  const [left, right] = cells('booklet', 'a4');
  assert.deepEqual(left, { x: 0, y: 0, w: 420.945, h: 595.28 });
  assert.equal(right.x, 420.945);
  const four = cells('four', 'letter');
  assert.deepEqual(four[0], { x: 0, y: 396, w: 306, h: 396 }, 'the first page top left');
  assert.deepEqual(four[3], { x: 306, y: 0, w: 306, h: 396 }, 'the fourth bottom right');
});

test('an A4 page fills an A5 half exactly; a landscape one sits centred', () => {
  const [, right] = cells('booklet', 'a4');
  const a4 = fitInto(right, 595.28, 841.89);
  assert.ok(Math.abs(a4.scale - 0.7071) < 0.0002, `scale ${a4.scale}`);
  assert.ok(Math.abs(a4.x - right.x) < 0.1 && Math.abs(a4.y) < 0.1 && Math.abs(a4.w - right.w) < 0.1, "A4 and A5 differ by a few hundredths of a point");
  const wide = fitInto(right, 841.89, 595.28);
  assert.ok(Math.abs(wide.w - right.w) < 0.01);
  assert.ok(Math.abs(wide.y - (595.28 - wide.h) / 2) < 0.01, 'centred up and down');
});

test('a turned page is drawn turned back, filling the box it shows in', () => {
  // A page 100 × 200 (its own size), shown in a box at (10, 20).
  const apply = (p, u, v) => {
    const a = (p.rotate * Math.PI) / 180;
    return [p.x + Math.cos(a) * u - Math.sin(a) * v, p.y + Math.sin(a) * u + Math.cos(a) * v];
  };
  const corners = (p) => [apply(p, 0, 0), apply(p, p.width, 0), apply(p, 0, p.height), apply(p, p.width, p.height)];
  const span = (pts) => [Math.min(...pts.map((q) => q[0])), Math.min(...pts.map((q) => q[1])), Math.max(...pts.map((q) => q[0])), Math.max(...pts.map((q) => q[1]))].map((v) => Math.round(v * 1000) / 1000);
  for (const [rot, box] of [
    [0, { x: 10, y: 20, w: 50, h: 100 }],
    [90, { x: 10, y: 20, w: 100, h: 50 }],
    [180, { x: 10, y: 20, w: 50, h: 100 }],
    [270, { x: 10, y: 20, w: 100, h: 50 }],
    [-90, { x: 10, y: 20, w: 100, h: 50 }],
  ]) {
    const p = placePage(box, 100, 200, rot);
    assert.deepEqual(span(corners(p)), [box.x, box.y, box.x + box.w, box.y + box.h], `turned ${rot}`);
  }
  // Turned 90° clockwise on screen: the page's own top left ends up at the box's top right.
  const p = placePage({ x: 0, y: 0, w: 200, h: 100 }, 100, 200, 90);
  assert.deepEqual(apply(p, 0, 200).map(Math.round), [200, 100]);
  assert.equal(p.rotate, -90);
});

test('marks: a dashed fold for a booklet, cuts for 2 and 4 to a sheet, inside the paper', () => {
  const fold = marks('booklet', 'a4');
  assert.equal(fold.length, 2);
  assert.ok(fold.every((m) => m.fold && m.x1 === 841.89 / 2));
  const four = marks('four', 'a4');
  assert.equal(four.length, 4);
  assert.ok(four.every((m) => !m.fold));
  for (const m of four) for (const v of [m.x1, m.x2]) assert.ok(v > 0 && v < 595.28);
});

test('counts: sides, sheets and the blanks added', () => {
  assert.deepEqual(counts('booklet', 6), { sides: 4, sheets: 2, blanks: 2 });
  assert.deepEqual(counts('booklet', 8), { sides: 4, sheets: 2, blanks: 0 });
  assert.deepEqual(counts('two', 5), { sides: 3, sheets: 3, blanks: 1 });
  assert.deepEqual(counts('four', 9), { sides: 3, sheets: 3, blanks: 3 });
});

test('the sheets written: one PDF page a side, each page embedded once per use, marks as lines', async () => {
  const { PDFDocument, PDFName, StandardFonts, degrees, decodePDFRawStream, PDFArray } = await import('pdf-lib');
  const { writeBooklet } = await import('../../src/tools/booklet/write.ts');
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= 6; i++) doc.addPage([595.28, 841.89]).drawText(`Page ${i}`, { x: 50, y: 700, size: 40, font });
  doc.getPage(3).setRotation(degrees(90));
  const source = await PDFDocument.load(await doc.save());
  const out = await PDFDocument.load(await writeBooklet(source, { mode: 'booklet', paper: 'a4', lastOnBack: false, marks: true }));
  assert.equal(out.getPageCount(), 4);
  for (const p of out.getPages()) assert.deepEqual([p.getWidth(), p.getHeight()], [841.89, 595.28]);
  const used = out.getPages().map((p) => p.node.Resources().lookup(PDFName.of('XObject'))?.keys().length ?? 0);
  assert.deepEqual(used, [1, 1, 2, 2], 'blank cells draw nothing');
  // The fourth page (turned) sits on the last side's left, turned back by −90°: cos 0, sin −1.
  const contents = out.getPage(3).node.Contents();
  const streams = contents instanceof PDFArray ? contents.asArray().map((r) => out.context.lookup(r)) : [contents];
  const ops = streams.map((s) => Buffer.from(decodePDFRawStream(s).decode()).toString('latin1')).join('\n');
  assert.match(ops, /(?:^|\n)(?:0|0\.0{10,}\d+) -1 1 (?:0|0\.0{10,}\d+) 0 0 cm\n/, 'turned a quarter clockwise');
  assert.match(ops, /\[2 2\] 0 d/, 'the fold is dashed');
  const twoUp = await PDFDocument.load(await writeBooklet(source, { mode: 'four', paper: 'letter', lastOnBack: false, marks: false }));
  assert.equal(twoUp.getPageCount(), 2);
  assert.deepEqual([twoUp.getPage(0).getWidth(), twoUp.getPage(0).getHeight()], [612, 792]);
});
