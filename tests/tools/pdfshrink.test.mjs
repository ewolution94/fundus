import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zlibSync } from 'fflate';
import { PDFDocument, PDFName, PDFRawStream, PDFRef, pushGraphicsState, popGraphicsState, concatTransformationMatrix, drawObject } from 'pdf-lib';
import { verdict, paints, multiply, drawnSize, targetSize, unpredict, toRgba, jpegInfo, withoutExif, pickStep, worthIt, STEPS, IDENTITY } from '../../src/tools/pdfshrink/pdfshrink.ts';
import { survey, sourceOf, writeAt } from '../../src/tools/pdfshrink/write.ts';

const near = (a, b, what, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${what}: ${a} vs ${b}`);
const bytes = (s) => new Uint8Array([...s].map((c) => c.charCodeAt(0)));

const facts = (over = {}) => ({ width: 1000, height: 800, bits: 8, filters: ['DCTDecode'], space: 'rgb', stencil: false, exact: false, bytes: 200_000, ...over });

test('which pictures are written again, and why the rest aren’t', () => {
  assert.deepEqual(verdict(facts()), { ok: true, kind: 'jpeg' });
  assert.deepEqual(verdict(facts({ filters: ['FlateDecode'], space: 'gray' })), { ok: true, kind: 'raw' });
  assert.deepEqual(verdict(facts({ filters: [] })), { ok: true, kind: 'raw' }, 'not compressed at all');
  const why = (over) => verdict(facts(over)).reason;
  assert.equal(why({ space: 'cmyk' }), 'cmyk');
  assert.equal(why({ space: 'indexed', filters: ['FlateDecode'] }), 'indexed');
  assert.equal(why({ bits: 16, filters: ['FlateDecode'] }), 'depth');
  assert.equal(why({ bits: 1, filters: ['FlateDecode'] }), 'depth');
  assert.equal(why({ filters: ['JBIG2Decode'], bits: 1, space: 'gray' }), 'jbig2');
  assert.equal(why({ filters: ['JPXDecode'] }), 'jpx');
  assert.equal(why({ filters: ['CCITTFaxDecode'], bits: 1, space: 'gray' }), 'fax');
  assert.equal(why({ stencil: true, bits: 1 }), 'mask');
  assert.equal(why({ exact: true }), 'other', 'a Decode array or a colour key: exact colours');
  assert.equal(why({ filters: ['ASCII85Decode', 'FlateDecode'] }), 'other');
  assert.equal(why({ filters: ['LZWDecode'] }), 'other');
  assert.equal(why({ space: 'other' }), 'other');
  assert.equal(why({ bytes: 5_000 }), 'small');
  assert.equal(why({ width: 40, height: 30 }), 'small');
  assert.equal(worthIt(100_000, 94_999), true);
  assert.equal(worthIt(100_000, 95_000), false, 'five percent or it stays');
});

test('the drawing instructions read: where each XObject is drawn, q and Q and cm followed', () => {
  const content = bytes(
    [
      '% a comment with /Fake Do in it',
      'q 240 0 0 135 60 560 cm /Im0 Do Q',
      'BT /F1 12 Tf (a string with \\) and ( Do ) in it) Tj ET',
      'q 2 0 0 2 0 0 cm',
      'q 100 0 0 50 10 10 cm /Im#201 Do Q',
      '<4142> Tj',
      'BI /W 2 /H 1 /BPC 8 /CS /G ID \x00Do\xff EI',
      '0 50 -80 0 300 300 cm /Im0 Do',
      'Q /Im2 Do',
    ].join('\n'),
  );
  const found = paints(content);
  assert.deepEqual(
    found.map((p) => p.name),
    ['Im0', 'Im 1', 'Im0', 'Im2'],
    'names as the resources have them; nothing from comments, strings or the inline picture',
  );
  assert.deepEqual(found[0].m, [240, 0, 0, 135, 60, 560]);
  assert.deepEqual(found[1].m, [200, 0, 0, 100, 20, 20], 'inside a scaled q');
  assert.deepEqual(found[2].m, [0, 100, -160, 0, 600, 600], 'turned, still inside it');
  assert.deepEqual(found[3].m, IDENTITY, 'after Q, back to the start');
  // Turned 90°: along its own width it's 100 pt, along its height 160 pt.
  assert.deepEqual(drawnSize(found[2].m), { w: 100, h: 160 });
  // Starting from a form's matrix.
  assert.deepEqual(paints(bytes('q 10 0 0 10 0 0 cm /X Do Q'), [3, 0, 0, 3, 5, 5])[0].m, [30, 0, 0, 30, 5, 5]);
  assert.deepEqual(multiply([1, 0, 0, 1, 10, 20], [2, 0, 0, 2, 0, 0]), [2, 0, 0, 2, 20, 40]);
});

test('the pixels a picture needs: from where it’s drawn, never more than it has', () => {
  // The holiday photo: 3840 px drawn 240 pt wide is 1152 dpi; at 150 dpi it needs 500 px.
  assert.deepEqual(targetSize(3840, 2160, { w: 240, h: 135 }, { w: 595, h: 842 }, 150), { width: 500, height: 281, basis: 'drawn', before: 1152, after: 150 });
  // Already under: kept at its size.
  assert.deepEqual(targetSize(900, 506, { w: 515, h: 289.5 }, { w: 595, h: 842 }, 150), { width: 900, height: 506, basis: 'drawn', before: 126, after: 126 });
  // Stretched: the sharper need wins, so neither side drops under the resolution.
  const t = targetSize(1000, 1000, { w: 72, h: 144 }, { w: 595, h: 842 }, 100);
  assert.deepEqual([t.width, t.height], [200, 200]);
  assert.equal(t.after, 100);
  // Not found drawn: as if its long side spanned the page's (842 pt at 150 dpi is 1754 px).
  const page = targetSize(4000, 3000, null, { w: 595, h: 842 }, 150);
  assert.deepEqual([page.width, page.height, page.basis], [1754, 1316, 'page']);
  assert.equal(targetSize(1000, 800, null, { w: 595, h: 842 }, 150).width, 1000);
});

/** PNG's row filters, applied as a writer would, to test undoing them. */
function pngFilter(raw, width, colors, types) {
  const row = width * colors;
  const rows = raw.length / row;
  const out = new Uint8Array(rows * (row + 1));
  for (let r = 0; r < rows; r++) {
    const type = types[r % types.length];
    out[r * (row + 1)] = type;
    for (let k = 0; k < row; k++) {
      const x = raw[r * row + k];
      const a = k >= colors ? raw[r * row + k - colors] : 0;
      const b = r ? raw[(r - 1) * row + k] : 0;
      const c = r && k >= colors ? raw[(r - 1) * row + k - colors] : 0;
      const p = a + b - c;
      const pr = Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c) ? a : Math.abs(p - b) <= Math.abs(p - c) ? b : c;
      const pred = [0, a, b, (a + b) >> 1, pr][type];
      out[r * (row + 1) + 1 + k] = (x - pred) & 255;
    }
  }
  return out;
}

const pixels = (width, height, colors, seed = 1) => {
  const out = new Uint8Array(width * height * colors);
  for (let i = 0; i < out.length; i++) {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
    out[i] = (i % 97) + (seed >>> 28);
  }
  return out;
};

test('PNG and TIFF predictors undone: every row filter', () => {
  const raw = pixels(7, 10, 3);
  const filtered = pngFilter(raw, 7, 3, [0, 1, 2, 3, 4]);
  assert.deepEqual(unpredict(filtered, { predictor: 15, colors: 3, bits: 8, columns: 7 }), raw);
  const grey = pixels(5, 4, 1, 9);
  assert.deepEqual(unpredict(pngFilter(grey, 5, 1, [4, 3]), { predictor: 12, colors: 1, bits: 8, columns: 5 }), grey);
  // TIFF 2: each sample the difference to the one on its left.
  const tiff = new Uint8Array([10, 20, 30, 5, 5, 5, 250, 10, 0]);
  assert.deepEqual([...unpredict(tiff, { predictor: 2, colors: 3, bits: 8, columns: 3 })], [10, 20, 30, 15, 25, 35, 9, 35, 35]);
  assert.equal(unpredict(tiff, { predictor: 1, colors: 3, bits: 8, columns: 3 }), tiff);
});

test('grey and RGB samples as RGBA; too few is null', () => {
  assert.deepEqual([...toRgba(new Uint8Array([0, 128]), 2, 1, 1)], [0, 0, 0, 255, 128, 128, 128, 255]);
  assert.deepEqual([...toRgba(new Uint8Array([1, 2, 3]), 1, 1, 3)], [1, 2, 3, 255]);
  assert.equal(toRgba(new Uint8Array(5), 2, 1, 3), null);
});

/** A JPEG's head: SOI, an APP0, maybe an EXIF APP1, the frame header; then `fill` bytes of "data". */
function fakeJpeg(width, height, { components = 3, exif = false, fill = 100 } = {}) {
  const parts = [0xff, 0xd8, 0xff, 0xe0, 0x00, 0x07, 0x4a, 0x46, 0x49, 0x46, 0x00];
  if (exif) parts.push(0xff, 0xe1, 0x00, 0x0a, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00, 0x4d, 0x4d);
  parts.push(0xff, 0xc0, 0x00, 8 + 3 * components, 0x08, height >> 8, height & 255, width >> 8, width & 255, components);
  for (let k = 1; k <= components; k++) parts.push(k, 0x11, 0x00);
  parts.push(0xff, 0xda, 0x00, 0x02);
  const out = new Uint8Array(parts.length + fill + 2);
  out.set(parts);
  out.set([0xff, 0xd9], parts.length + fill);
  return out;
}

test('a JPEG’s size and colours from its frame header; its EXIF taken out before a browser reads it', () => {
  assert.deepEqual(jpegInfo(fakeJpeg(3840, 2160)), { width: 3840, height: 2160, components: 3 });
  assert.deepEqual(jpegInfo(fakeJpeg(10, 20, { components: 4, exif: true })), { width: 10, height: 20, components: 4 });
  assert.equal(jpegInfo(new Uint8Array([1, 2, 3])), null);
  const plain = fakeJpeg(8, 8);
  assert.equal(withoutExif(plain), plain, 'nothing to take out: the same bytes');
  const turned = fakeJpeg(8, 8, { exif: true });
  const out = withoutExif(turned);
  assert.equal(out.length, turned.length - 12);
  assert.deepEqual(out, plain, 'the rest byte for byte, the picture data included');
});

test('to a size: the sharpest step that fits, found in a few tries', async () => {
  const sizes = [900, 700, 520, 480, 300, 200, 150, 120];
  let tries = 0;
  const at = async (i) => (tries++, sizes[i]);
  assert.deepEqual(await pickStep(sizes.length, at, 500), { index: 3, bytes: 480, reached: true });
  assert.ok(tries <= 5, `${tries} tries`);
  tries = 0;
  assert.deepEqual(await pickStep(sizes.length, at, 1000), { index: 0, bytes: 900, reached: true });
  assert.equal(tries, 1, 'the first fits: no more');
  assert.deepEqual(await pickStep(sizes.length, at, 100), { index: 7, bytes: 120, reached: false }, 'out of reach: the smallest, and says so');
  assert.deepEqual(await pickStep(sizes.length, at, 120), { index: 7, bytes: 120, reached: true });
  assert.equal(STEPS.length, 8);
  assert.ok(STEPS.every((s, i) => !i || s.dpi < STEPS[i - 1].dpi || s.quality < STEPS[i - 1].quality), 'each step gives something up');
});

// ── The file ─────────────────────────────────────────────────────────────────────────────────

/** A PDF with one of each: a big JPEG, a Flate picture with a predictor drawn inside a form, one with
 *  a soft mask, a CMYK JPEG, a 16-bit one, one listed but never drawn, and one used on two pages. */
async function sample() {
  const doc = await PDFDocument.create();
  const A4 = [595, 842];
  const one = doc.addPage(A4);
  const two = doc.addPage(A4);
  const photo = await doc.embedJpg(fakeJpeg(3000, 2000, { fill: 60_000 }));
  one.drawImage(photo, { x: 50, y: 500, width: 300, height: 200 });
  // Drawn small on page 1 and big on page 2: the big one counts.
  two.drawImage(photo, { x: 0, y: 0, width: 450, height: 300 });
  const cmyk = await doc.embedJpg(fakeJpeg(800, 600, { components: 4, fill: 30_000 }));
  one.drawImage(cmyk, { x: 50, y: 50, width: 200, height: 150 });

  const raw = pixels(200, 100, 3, 5);
  const filtered = doc.context.register(
    doc.context.stream(zlibSync(pngFilter(raw, 200, 3, [2, 4, 1])), {
      Type: 'XObject', Subtype: 'Image', Width: 200, Height: 100, ColorSpace: 'DeviceRGB', BitsPerComponent: 8, Filter: 'FlateDecode',
      DecodeParms: { Predictor: 15, Colors: 3, BitsPerComponent: 8, Columns: 200 },
    }),
  );
  const form = doc.context.register(
    doc.context.flateStream('q 100 0 0 50 0 0 cm /Pic Do Q', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 200, 100], Matrix: [0.5, 0, 0, 0.5, 0, 0], Resources: { XObject: { Pic: filtered } } }),
  );
  const fm = two.node.newXObject('Fm', form);
  two.pushOperators(pushGraphicsState(), concatTransformationMatrix(1, 0, 0, 1, 300, 400), drawObject(fm), popGraphicsState());

  const mask = doc.context.register(doc.context.flateStream(new Uint8Array(300 * 200).fill(128), { Type: 'XObject', Subtype: 'Image', Width: 300, Height: 200, ColorSpace: 'DeviceGray', BitsPerComponent: 8 }));
  const masked = doc.context.register(doc.context.flateStream(pixels(300, 200, 3, 8), { Type: 'XObject', Subtype: 'Image', Width: 300, Height: 200, ColorSpace: 'DeviceRGB', BitsPerComponent: 8, SMask: mask, Interpolate: true }));
  const deep = doc.context.register(doc.context.flateStream(pixels(100, 100, 6, 2), { Type: 'XObject', Subtype: 'Image', Width: 100, Height: 100, ColorSpace: 'DeviceRGB', BitsPerComponent: 16 }));
  const unseen = doc.context.register(doc.context.flateStream(pixels(400, 300, 1, 4), { Type: 'XObject', Subtype: 'Image', Width: 400, Height: 300, ColorSpace: 'DeviceGray', BitsPerComponent: 8 }));
  const m = one.node.newXObject('Masked', masked);
  const d = one.node.newXObject('Deep', deep);
  one.node.newXObject('Unseen', unseen);
  one.pushOperators(pushGraphicsState(), concatTransformationMatrix(150, 0, 0, 100, 300, 300), drawObject(m), popGraphicsState());
  one.pushOperators(pushGraphicsState(), concatTransformationMatrix(100, 0, 0, 100, 400, 100), drawObject(d), popGraphicsState());
  return { bytes: await doc.save(), raw };
}

/** A model of the canvas: a "JPEG" of the asked size, about a byte per 40 pixels at quality 0.72. */
const codec = async (source, width, height, quality) => fakeJpeg(width, height, { fill: Math.round(((width * height) / 40) * (quality / 0.72)) });

const byWidth = (pictures) => Object.fromEntries(pictures.map((p) => [p.facts.width, p]));

test('every picture found with how big it’s drawn, forms followed', async () => {
  const { bytes, raw } = await sample();
  const doc = await PDFDocument.load(bytes);
  const pictures = byWidth(await survey(doc));
  assert.deepEqual(Object.keys(pictures).map(Number).sort((a, b) => a - b), [100, 200, 300, 400, 800, 3000], 'the soft mask is part of its picture, not one of them');
  assert.deepEqual(pictures[3000].pages, [0, 1]);
  assert.deepEqual(pictures[3000].drawn, { w: 450, h: 300 }, 'the biggest of its two');
  assert.deepEqual(pictures[200].drawn, { w: 50, h: 25 }, 'inside the form: its cm, then the form’s matrix');
  assert.equal(pictures[400].drawn, null, 'listed, never drawn');
  assert.deepEqual(pictures[800].verdict, { ok: false, reason: 'cmyk' });
  assert.deepEqual(pictures[100].verdict, { ok: false, reason: 'depth' });
  assert.deepEqual(pictures[200].predictor, { predictor: 15, colors: 3, bits: 8, columns: 200 });
  // The predictor's picture, read back to its pixels.
  const source = sourceOf(pictures[200]);
  assert.equal(source.kind, 'raw');
  assert.deepEqual([...source.rgba.slice(0, 8)], [raw[0], raw[1], raw[2], 255, raw[3], raw[4], raw[5], 255]);
  assert.deepEqual([...source.rgba.slice(-4)], [...raw.slice(-3), 255]);
});

test('written again: smaller JPEGs where it’s worth it, the rest as it was, the file put back after', async () => {
  const { bytes } = await sample();
  const doc = await PDFDocument.load(bytes);
  const pictures = await survey(doc);
  const before = new Map(pictures.map((p) => [p.ref.toString(), doc.context.lookup(p.ref)]));
  const made = new Map();
  const seen = [];
  const written = await writeAt(doc, pictures, { dpi: 150, quality: 0.72 }, codec, made, (n, total) => seen.push(`${n}/${total}`));
  assert.deepEqual(seen, ['1/4', '2/4', '3/4', '4/4']);
  for (const p of pictures) assert.equal(doc.context.lookup(p.ref), before.get(p.ref.toString()), 'the document is as it came');
  const outcome = Object.fromEntries(written.outcomes.map((o) => [o.picture.facts.width, o]));
  assert.deepEqual([outcome[3000].target.width, outcome[3000].target.height], [938, 625], '450 pt at 150 dpi');
  assert.ok(outcome[3000].jpg);
  assert.deepEqual([outcome[200].target.width, outcome[200].target.height, outcome[200].target.basis], [104, 52, 'drawn'], 'drawn 50 pt wide in its form');
  assert.equal(outcome[800].reason, 'cmyk');

  const out = await PDFDocument.load(written.bytes);
  assert.equal(out.getPageCount(), 2);
  assert.ok(Buffer.from(written.bytes).toString('latin1').includes('/ObjStm'), 'saved with object streams');
  const stream = (p) => out.context.lookup(p.ref);
  const photo = stream(pictures.find((p) => p.facts.width === 3000));
  assert.equal(photo.dict.get(PDFName.of('Width')).asNumber(), 938);
  assert.equal(photo.dict.get(PDFName.of('Filter')), PDFName.of('DCTDecode'));
  assert.deepEqual(jpegInfo(photo.contents), { width: 938, height: 625, components: 3 });
  // The masked one: a JPEG now, its soft mask and the rest of its dictionary kept.
  const masked = stream(pictures.find((p) => p.facts.width === 300));
  assert.equal(masked.dict.get(PDFName.of('Filter')), PDFName.of('DCTDecode'));
  assert.ok(masked.dict.get(PDFName.of('SMask')) instanceof PDFRef);
  assert.equal(out.context.lookup(masked.dict.get(PDFName.of('SMask'))).dict.get(PDFName.of('Width')).asNumber(), 300);
  assert.equal(masked.dict.get(PDFName.of('Interpolate')).asBoolean(), true);
  assert.equal(masked.dict.get(PDFName.of('ColorSpace')), PDFName.of('DeviceRGB'));
  // Listed, never drawn: measured against its page (842 pt at 150 dpi is more than its 400 px).
  const unseen = written.outcomes.find((o) => o.picture.facts.width === 400);
  assert.equal(unseen.target.basis, 'page');
  // Left alone: the same bytes.
  for (const width of [100, 800]) {
    const p = pictures.find((q) => q.facts.width === width);
    assert.deepEqual(stream(p).contents, p.original.contents, `${width} px: untouched`);
  }
  // Made once: the same step again asks the codec for nothing.
  seen.length = 0;
  await writeAt(doc, pictures, { dpi: 150, quality: 0.72 }, codec, made, (n, total) => seen.push(`${n}/${total}`));
  assert.deepEqual(seen, []);
});

test('a JPEG no smaller than the picture leaves it; a codec that can’t read one too; a write no longer wanted stops', async () => {
  const { bytes } = await sample();
  const doc = await PDFDocument.load(bytes);
  const pictures = await survey(doc);
  const failing = async () => {
    throw new Error('unreadable');
  };
  const written = await writeAt(doc, pictures, { dpi: 150, quality: 0.72 }, failing, new Map());
  assert.equal(written.outcomes.filter((o) => o.reason === 'broken').length, 4);
  const bigger = async (source, width, height) => fakeJpeg(width, height, { fill: 2_000_000 });
  const same = await writeAt(doc, pictures, { dpi: 150, quality: 0.72 }, bigger, new Map());
  assert.deepEqual(
    Object.fromEntries(same.outcomes.map((o) => [o.picture.facts.width, [o.reason, o.jpg]])),
    { 100: ['depth', null], 200: [null, null], 300: [null, null], 400: [null, null], 800: ['cmyk', null], 3000: [null, null] },
    'tried, kept: no reason given, no JPEG',
  );
  const out = await PDFDocument.load(same.bytes);
  for (const p of pictures) assert.deepEqual(out.context.lookup(p.ref).contents, p.original.contents);
  assert.equal(await writeAt(doc, pictures, { dpi: 100, quality: 0.72 }, codec, new Map(), undefined, () => false), null);
  for (const p of pictures) assert.ok(doc.context.lookup(p.ref) instanceof PDFRawStream && doc.context.lookup(p.ref) === p.original);
});
