import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument, PDFName, StandardFonts, degrees } from 'pdf-lib';
import { joinRuns, fold, findAll, pieces, snippet, runBox, findBoxes, clampBox, dragBox, moveBox, resizeBox, pixelBox } from '../../src/tools/redact/redact.ts';
import { assemble } from '../../src/tools/redact/write.ts';

/** A run as pdf.js gives it: horizontal, `size` points, starting at (x, y), each letter `size / 2` wide. */
const run = (str, x, y, size = 10, hasEOL = true) => ({ str, transform: [size, 0, 0, size, x, y], width: (str.length * size) / 2, height: size, hasEOL, ascent: 0.9, descent: -0.2 });
/** pdf.js's viewport of an upright A4 page at scale 1: y turned over. */
const A4 = { transform: [1, 0, 0, -1, 0, 842], width: 595, height: 842 };
/** The same page turned 90°: its left edge at the top (pdf.js: [0, 1, 1, 0, 0, 0]). */
const A4_90 = { transform: [0, 1, 1, 0, 0, 0], width: 842, height: 595 };

const near = (a, b, what, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${what}: ${a} vs ${b}`);

test('a page’s runs joined: each character knows its run, line breaks belong to none', () => {
  const j = joinRuns([run('Tenant:', 60, 700, 13, false), run(' ', 107, 700, 13, false), run('Erika Mustermann', 130, 700)]);
  assert.equal(j.text, 'Tenant: Erika Mustermann\n');
  assert.deepEqual(j.at[8], { run: 2, i: 0 });
  assert.deepEqual(j.at.at(-1), { run: -1, i: 0 });
});

test('found as typed: case, accents and spaces set aside', () => {
  const j = joinRuns([run('IBAN: DE89 3704 0044 0532 0130 00'), run('Jörg Müller, MÜLLER Str.')]);
  const iban = findAll(j, 'de89370400440532013000', false);
  assert.equal(iban.length, 1);
  assert.equal([...j.text].slice(iban[0].from, iban[0].to).join(''), 'DE89 3704 0044 0532 0130 00');
  assert.equal(findAll(j, 'muller', false).length, 2);
  assert.equal(findAll(j, 'Jorg  Muller', false).length, 1);
  assert.deepEqual(findAll(j, '   ', false), []);
  assert.equal(fold('Ü'), 'u');
  assert.equal(fold('ß'), 'ß');
});

test('whole words: Mustermann, but not Mustermannweg', () => {
  const j = joinRuns([run('Erika Mustermann'), run('Mustermannweg 5, Mustermann-Straße'), run('Signed by Erika Mustermann.')]);
  assert.equal(findAll(j, 'Mustermann', false).length, 4);
  const whole = findAll(j, 'Mustermann', true);
  assert.equal(whole.length, 3, 'a hyphen or a full stop ends a word; "weg" doesn’t');
  assert.deepEqual(
    whole.map((m) => snippet(j, m.from, m.to, 6)),
    ['Erika Mustermann Muste…', '…eg 5, Mustermann-Straß…', '…Erika Mustermann.'],
  );
});

test('finds don’t overlap: "aa" in "aaaa" twice', () => {
  assert.equal(findAll(joinRuns([run('aaaa')]), 'aa', false).length, 2);
});

test('a find over a line break covers a piece of each run', () => {
  const j = joinRuns([run('Erika'), run('Mustermann lives here')]);
  const [m] = findAll(j, 'Erika Mustermann', false);
  assert.deepEqual(pieces(j, m.from, m.to), [
    { run: 0, from: 0, to: 5 },
    { run: 1, from: 0, to: 10 },
  ]);
  assert.equal(findBoxes([run('Erika', 60, 700), run('Mustermann lives here', 60, 680)], j, m.from, m.to, A4).length, 2);
});

test('the box over part of a run, on an upright page: its letters, a little more, ascent to descent', () => {
  // "Erika Mustermann" at (130, 700), 13 pt: each letter 6.5 pt wide here; "Mustermann" is letters 6–16.
  const r = run('Erika Mustermann', 130, 700, 13);
  const box = runBox(r, 6, 16, A4);
  const pad = 13 * 0.08;
  near(box.x * 595, 130 + 6 * 6.5 - pad, 'left');
  near((box.x + box.w) * 595, 130 + 16 * 6.5 + pad, 'right');
  near(box.y * 842, 842 - (700 + 0.9 * 13 + pad), 'top');
  near((box.y + box.h) * 842, 842 - (700 - 0.2 * 13 - pad), 'bottom');
  // A measure that knows the letters' real widths moves the edges.
  const wide = runBox(r, 0, 1, A4, (text) => [...text].reduce((sum, ch) => sum + (ch === 'E' ? 3 : 1), 0));
  near((wide.x + wide.w) * 595, 130 + (3 / 18) * r.width + pad, 'E is three times as wide');
});

test('on a page turned 90°, the box turns with it', () => {
  const r = run('Erika', 100, 300, 10);
  const box = runBox(r, 0, 5, A4_90);
  // Turned 90°: user x runs down the page as shown, user y across it.
  const pad = 0.8;
  near(box.y * 595, 100 - pad, 'starts down the page where the run starts');
  near((box.y + box.h) * 595, 100 + 25 + pad, 'and ends 25 pt further down');
  near(box.x * 842, 300 - 2 - pad, 'descent on the left');
  near((box.x + box.w) * 842, 300 + 9 + pad, 'ascent on the right');
  assert.equal(runBox(run('', 0, 0), 0, 0, A4), null);
});

test('boxes drawn, moved and resized stay on the page', () => {
  assert.deepEqual(dragBox(0.5, 0.6, 0.2, 0.1), { x: 0.2, y: 0.1, w: 0.3, h: 0.5 });
  const b = dragBox(0.9, 0.9, 1.4, 1.2);
  assert.ok(b.x + b.w <= 1 && b.y + b.h <= 1);
  assert.deepEqual(moveBox({ x: 0.8, y: 0.1, w: 0.3, h: 0.1 }, 0.5, -0.5), { x: 0.7, y: 0, w: 0.3, h: 0.1 });
  assert.deepEqual(resizeBox({ x: 0.5, y: 0.5, w: 0.1, h: 0.1 }, 1, -1), { x: 0.5, y: 0.5, w: 0.5, h: 0.01 });
  const c = clampBox({ x: -0.1, y: 0.5, w: 0.3, h: 0.1 });
  assert.deepEqual([c.x, c.y], [0, 0.5]);
  near(c.w, 0.2, 'the part on the page');
  near(c.h, 0.1, 'height');
});

test('a box in pixels covers every pixel it touches', () => {
  assert.deepEqual(pixelBox({ x: 0.101, y: 0.2, w: 0.3, h: 0.0001 }, 1000, 500), { x: 101, y: 100, w: 300, h: 1 });
  assert.deepEqual(pixelBox({ x: 0.9, y: 0.9, w: 0.2, h: 0.2 }, 100, 100), { x: 90, y: 90, w: 10, h: 10 });
});

/** The header of a JPEG, enough for pdf-lib to read its size (it never decodes it). */
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x00, 0x10, 0x00, 0x20, 0x03, 0x01, 0x22, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01, 0xff, 0xd9]);

test('put together: kept pages copied, rebuilt ones a picture, none of the old file’s details', async () => {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  doc.setTitle('Erika’s contract');
  doc.setAuthor('Erika Mustermann');
  doc.catalog.set(PDFName.of('Metadata'), doc.context.register(doc.context.stream('<x:xmpmeta>Erika</x:xmpmeta>', { Type: 'Metadata', Subtype: 'XML' })));
  for (let i = 1; i <= 3; i++) doc.addPage([595, 842]).drawText(`Page ${i}`, { x: 50, y: 700, size: 20, font });
  doc.getPage(2).setRotation(degrees(90));
  doc.getPage(1).node.set(PDFName.of('Metadata'), doc.context.register(doc.context.stream('page xmp', {})));
  const source = await PDFDocument.load(await doc.save());
  const out = await PDFDocument.load(await assemble(source, [{ jpg: jpeg, width: 595, height: 842 }, { keep: 1 }, { jpg: jpeg, width: 842, height: 595 }]), { updateMetadata: false });
  assert.equal(out.getPageCount(), 3);
  assert.deepEqual(
    out.getPages().map((p) => [p.getWidth(), p.getHeight(), p.getRotation().angle]),
    [
      [595, 842, 0],
      [595, 842, 0],
      [842, 595, 0],
    ],
    'the turned page is rebuilt as shown, upright',
  );
  // Asked first: pdf-lib's getTitle() makes an empty one.
  assert.equal(out.context.trailerInfo.Info, undefined, 'no Info dictionary');
  assert.equal(out.getTitle(), undefined);
  assert.equal(out.getAuthor(), undefined);
  assert.equal(out.catalog.get(PDFName.of('Metadata')), undefined, 'no XMP');
  assert.equal(out.getPage(1).node.get(PDFName.of('Metadata')), undefined, 'not on the kept page either');
  const fonts = (n) => out.getPage(n).node.Resources().lookup(PDFName.of('Font'))?.keys().length ?? 0;
  assert.deepEqual([fonts(0), fonts(1), fonts(2)], [0, 1, 0], 'only the kept page has text');
});
