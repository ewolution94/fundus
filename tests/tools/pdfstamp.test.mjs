import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument, StandardFonts, degrees, PDFArray, decodePDFRawStream } from 'pdf-lib';
import { canWrite, writable, numberText, numberFor, layoutPage, spotAt, textInPdf, boxInPdf, shownSize, MARGIN, CAP } from '../../src/tools/pdfstamp/pdfstamp.ts';
import { stampPdf } from '../../src/tools/pdfstamp/write.ts';

const word = { page: 'Page', of: 'of' };
const numbers = (over = {}) => ({ on: true, spot: 'bc', format: 'of', start: 1, skipFirst: false, ...over });
const noStamp = { on: false, text: '', place: 'across', opacity: 40, ink: 'red' };
const noLine = { on: false, text: '', spot: 'tl' };
/** Helvetica's widths, roughly: half the size a letter. */
const measure = (text, size) => text.length * size * 0.5;

/** pdf.js's viewport at scale 1 (display_utils.js): a PDF point to (u, v) on the page as shown. */
function viewport([x0, y0, x1, y1], rotation) {
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const [a, b, c, d] = { 0: [1, 0, 0, -1], 90: [0, 1, 1, 0], 180: [-1, 0, 0, 1], 270: [0, -1, -1, 0] }[((rotation % 360) + 360) % 360];
  const side = a === 0;
  const ox = side ? Math.abs(cy - y0) : Math.abs(cx - x0);
  const oy = side ? Math.abs(cx - x0) : Math.abs(cy - y0);
  const width = side ? y1 - y0 : x1 - x0;
  const height = side ? x1 - x0 : y1 - y0;
  const e = ox - a * cx - c * cy;
  const f = oy - b * cx - d * cy;
  return ([x, y]) => ({ u: (a * x + c * y + e) / width, v: (b * x + d * y + f) / height });
}

const near = (a, b, what, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${what}: ${a} vs ${b}`);

test('what Helvetica writes: WinAnsi, checked against pdf-lib itself', async () => {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let c = 0x20; c < 0x3000; c++) {
    const ch = String.fromCodePoint(c);
    let ok = true;
    try {
      font.encodeText(ch);
    } catch {
      ok = false;
    }
    // pdf-lib also takes a few control-like code points (0x7f, 0xad …) we don't need: only "ours ⊂ its".
    if (canWrite(ch)) assert.ok(ok, `U+${c.toString(16)} ${ch} said writable but pdf-lib refuses it`);
  }
  for (const ch of 'äöüßÄÖÜ€„“”‚‘’–—…•™éèçñ') assert.ok(canWrite(ch), ch);
  for (const ch of 'łŁőű王→✓') assert.ok(!canWrite(ch), ch);
});

test('a text made writable: plain letters for the ones it lacks, the rest left out and named', () => {
  assert.deepEqual(writable('Grüße, 5 € – „Kopie“'), { text: 'Grüße, 5 € – „Kopie“', dropped: [] });
  assert.deepEqual(writable('Łódź'), { text: 'ódz', dropped: ['Ł'] });
  assert.deepEqual(writable('Kőrösi Ștefan'), { text: 'Korösi Stefan', dropped: [] });
  assert.deepEqual(writable('王 → ok\tthen'), { text: ' ok then', dropped: ['王', '→'] });
  assert.deepEqual(writable('a  b'), { text: 'a  b', dropped: [] }, 'spaces typed stay');
});

test('page numbers: three ways, a start, the first page left out but counted', () => {
  assert.equal(numberText(3, 9, 'n', word), '3');
  assert.equal(numberText(3, 9, 'of', word), '3 / 9');
  assert.equal(numberText(3, 9, 'page', { page: 'Seite', of: 'von' }), 'Seite 3 von 9');
  assert.equal(numberFor(0, 9, numbers(), word), '1 / 9');
  assert.equal(numberFor(8, 9, numbers({ start: 5 }), word), '13 / 13');
  assert.equal(numberFor(0, 9, numbers({ skipFirst: true }), word), null);
  assert.equal(numberFor(1, 9, numbers({ skipFirst: true }), word), '2 / 9', 'the first page still counts');
  assert.equal(numberFor(1, 9, numbers({ skipFirst: true, start: 0, format: 'n' }), word), '1', 'start at 0: the second page says 1');
  assert.equal(numberFor(0, 9, numbers({ on: false }), word), null);
});

test('six spots, 10 mm in from the edges', () => {
  const [W, H] = [595, 842];
  assert.deepEqual(spotAt('tl', 40, 10, W, H), { x: MARGIN, y: MARGIN + 10 * CAP });
  assert.deepEqual(spotAt('bc', 40, 10, W, H), { x: (W - 40) / 2, y: H - MARGIN });
  assert.deepEqual(spotAt('br', 40, 10, W, H), { x: W - MARGIN - 40, y: H - MARGIN });
  assert.equal(spotAt('tr', 40, 10, W, H).x, W - MARGIN - 40);
});

test('a page laid out: the number, a line, the two sharing a spot', () => {
  const one = layoutPage(595, 842, '1 / 3', noStamp, noLine, 'bc', measure);
  assert.equal(one.texts.length, 1);
  assert.equal(one.texts[0].text, '1 / 3');
  const both = layoutPage(595, 842, '1 / 3', noStamp, { on: true, text: 'Contract', spot: 'tl' }, 'bc', measure);
  assert.deepEqual(both.texts.map((t) => t.text).sort(), ['1 / 3', 'Contract']);
  const shared = layoutPage(595, 842, '1 / 3', noStamp, { on: true, text: 'Contract', spot: 'br' }, 'br', measure);
  assert.deepEqual(shared.texts.map((t) => t.text), ['Contract  ·  1 / 3']);
  assert.equal(layoutPage(595, 842, null, noStamp, { on: true, text: '  ', spot: 'tl' }, 'bc', measure).texts.length, 0, 'an empty line draws nothing');
});

test('the stamp across: corner to corner, centred on the page, bold, as see-through as asked', () => {
  const [W, H] = [595, 842];
  const ops = layoutPage(W, H, null, { on: true, text: 'CONFIDENTIAL', place: 'across', opacity: 40, ink: 'red' }, noLine, 'bc', measure);
  const [t] = ops.texts;
  near(t.angle, (Math.atan2(H, W) * 180) / Math.PI, 'angle');
  assert.equal(t.opacity, 0.4);
  assert.ok(t.bold);
  // The middle of its capitals is the middle of the page.
  const a = (t.angle * Math.PI) / 180;
  const tw = measure('CONFIDENTIAL', t.size);
  const mid = [t.x + (Math.cos(a) * tw) / 2 - (Math.sin(a) * CAP * t.size) / 2, t.y - (Math.sin(a) * tw) / 2 - (Math.cos(a) * CAP * t.size) / 2];
  near(mid[0], W / 2, 'centre across', 1e-6);
  near(mid[1], H / 2, 'centre down', 1e-6);
  near(tw, 0.72 * Math.hypot(W, H), 'three quarters of the diagonal', 1e-6);
  // A short word would grow huge: its capitals stop at a fifth of the page.
  const short = layoutPage(W, H, null, { on: true, text: 'COPY', place: 'across', opacity: 40, ink: 'red' }, noLine, 'bc', measure).texts[0];
  near(short.size * CAP, W / 5, 'capped', 1e-6);
  const corner = layoutPage(W, H, null, { on: true, text: 'COPY', place: 'corner', opacity: 100, ink: 'black' }, noLine, 'bc', measure);
  assert.equal(corner.boxes.length, 1);
  near(corner.boxes[0].x + corner.boxes[0].w, W - MARGIN, 'the frame ends at the right margin');
  near(corner.boxes[0].y, MARGIN, 'and starts at the top one');
});

test('on a page turned 90°, the number lands bottom right as shown, upright', () => {
  const shown = { view: [0, 0, 595, 842], rotation: 90 };
  const { width: W, height: H } = shownSize(shown);
  assert.deepEqual([W, H], [842, 595]);
  const ops = layoutPage(W, H, '3 / 3', noStamp, noLine, 'br', measure);
  const t = ops.texts[0];
  const at = textInPdf(t, shown);
  assert.equal(at.rotate, 90);
  const toShown = viewport(shown.view, 90);
  const start = toShown([at.x, at.y]);
  near(start.u * W, t.x, 'across', 1e-6);
  near(start.v * H, t.y, 'down', 1e-6);
  // Its baseline runs to the right on the page as shown: one point along pdf-lib's turn.
  const r = (at.rotate * Math.PI) / 180;
  const along = toShown([at.x + Math.cos(r), at.y + Math.sin(r)]);
  near((along.u - start.u) * W, 1, 'runs right', 1e-6);
  near((along.v - start.v) * H, 0, 'level', 1e-6);
  for (const rotation of [0, 180, 270]) {
    const s = { view: [10, 20, 605, 862], rotation };
    const { width, height } = shownSize(s);
    const op = layoutPage(width, height, '1', noStamp, noLine, 'tl', measure).texts[0];
    const p = textInPdf(op, s);
    const back = viewport(s.view, rotation)([p.x, p.y]);
    near(back.u * width, op.x, `turned ${rotation}: across`, 1e-6);
    near(back.v * height, op.y, `turned ${rotation}: down`, 1e-6);
  }
  const box = boxInPdf({ x: 100, y: 50, w: 80, h: 30, thickness: 2, ink: 'red', opacity: 1 }, shown);
  const bl = toShown([box.x, box.y]);
  near(bl.u * W, 100, 'frame left', 1e-6);
  near(bl.v * H, 80, 'frame bottom', 1e-6);
});

test('written: every page numbered in Helvetica, the stamp on each, nothing else changed', async () => {
  const doc = await PDFDocument.create();
  for (let i = 0; i < 3; i++) doc.addPage([595, 842]);
  doc.getPage(2).setRotation(degrees(90));
  const bytes = await doc.save();
  const out = await PDFDocument.load(
    await stampPdf(bytes, {
      numbers: numbers({ skipFirst: true }),
      stamp: { on: true, text: 'KOPIE', place: 'corner', opacity: 70, ink: 'grey' },
      line: { on: true, text: 'Vertrag', spot: 'tl' },
      word,
    }),
  );
  assert.equal(out.getPageCount(), 3);
  assert.equal(out.getPage(2).getRotation().angle, 90, 'the turn stays');
  const ops = out.getPages().map((p) => {
    const c = p.node.Contents();
    const streams = c instanceof PDFArray ? c.asArray().map((r) => out.context.lookup(r)) : [c];
    return streams.map((s) => Buffer.from(decodePDFRawStream(s).decode()).toString('latin1')).join('\n');
  });
  const strings = (text) => [...text.matchAll(/<([0-9A-Fa-f]+)>\s*Tj/g)].map((m) => Buffer.from(m[1], 'hex').toString('latin1'));
  assert.ok(!strings(ops[0]).includes('1 / 3'), 'no number on the first page');
  assert.ok(strings(ops[1]).includes('2 / 3'));
  assert.ok(strings(ops[2]).includes('3 / 3'));
  for (const o of ops) assert.ok(strings(o).includes('KOPIE') && strings(o).includes('Vertrag'));
  assert.match(ops[1], /\/GS-?\d*\s*gs|\/GS\d+ gs|gs\n/, 'the stamp is see-through (an ExtGState)');
});
