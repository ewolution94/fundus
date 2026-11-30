// F-406 Booklet, with pdf4-six.pdf (six pages saying "Page 1" … "Page 6", the fourth turned 90°), the
// 40-page sample PDF to photos' tests make, and the samples that fail. Each output is read back in
// node: its sheets' sizes with pdf-lib, and with pdf.js which page's text stands where on each side.

import { fileURLToPath } from 'node:url';
import { PDFDocument, PDFArray, decodePDFRawStream } from 'pdf-lib';
import { samples, opensWithBusyLine, paperInDark } from './pdfimg.e2e.mjs';
import { enlarged, longNamed, phoneTests } from './preview.mjs';

const fonts = fileURLToPath(new URL('../../node_modules/pdfjs-dist/standard_fonts/', import.meta.url));

/**
 * A PDF's text as pdf.js reads it, page by page (Round 4's PDF tests share it): each run's string,
 * where it starts as a fraction of the page as shown (u across, v down), the angle it runs at, and the
 * page's own facts.
 */
export async function textOf(bytes) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: bytes.slice(), standardFontDataUrl: fonts, verbosity: 0 }).promise;
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const vp = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    const runs = content.items
      .filter((i) => i.str.trim())
      .map((i) => {
        const [x, y] = vp.convertToViewportPoint(i.transform[4], i.transform[5]);
        const [ax, ay] = vp.convertToViewportPoint(i.transform[4] + i.transform[0], i.transform[5] + i.transform[1]);
        // The angle its baseline runs at on the page as shown, counter-clockwise, in degrees.
        const angle = (Math.atan2(y - ay, ax - x) * 180) / Math.PI;
        return { str: i.str, u: x / vp.width, v: y / vp.height, upright: Math.abs(ay - y) < 1e-6 && ax > x, angle, size: Math.hypot(i.transform[0], i.transform[1]) };
      });
    pages.push({ width: vp.width, height: vp.height, rotation: page.rotate, runs, text: runs.map((r) => r.str).join(' ') });
    page.cleanup();
  }
  await doc.loadingTask.destroy();
  return pages;
}

/** Which sample page stands in which cell of each side: "Page 3" at the left of a booklet's side, … */
async function layout(bytes, cols = 2) {
  return (await textOf(bytes)).map((p) => {
    const cells = Array(cols === 2 ? 2 : 4).fill(0);
    for (const r of p.runs) {
      const m = /^Page (\d)$/.exec(r.str);
      if (!m) continue;
      const col = r.u < 0.5 ? 0 : 1;
      const row = cols === 2 ? 0 : r.v < 0.5 ? 0 : 1;
      cells[row * 2 + col] = Number(m[1]);
    }
    return cells;
  });
}

/** The drawing operators of an output page, as text. */
async function operators(bytes, n) {
  const doc = await PDFDocument.load(bytes);
  const contents = doc.getPage(n).node.Contents();
  const streams = contents instanceof PDFArray ? contents.asArray().map((r) => doc.context.lookup(r)) : [contents];
  return streams.map((s) => Buffer.from(decodePDFRawStream(s).decode()).toString('latin1')).join('\n');
}

async function ready(page) {
  await page.locator('button.save:not([disabled])').waitFor();
}

export default {
  async 'six pages as a booklet: 6|1, 2|blank, blank|3, 4|5 on two A4 sheets, the text kept'({ open, drop, choose, save, assert, page, shot }) {
    await open('/make-a-booklet');
    await drop('pdf4-six.pdf');
    // The browser is American: its paper starts as Letter.
    await choose('Paper', 'A4');
    await ready(page);
    await page.getByText('2 blank pages added').waitFor();
    const out = await save();
    assert.equal(out.name, 'pdf4-six-booklet.pdf');
    const doc = await PDFDocument.load(out.bytes);
    assert.equal(doc.getPageCount(), 4, 'two sheets, front and back');
    for (const p of doc.getPages()) assert.deepEqual([p.getWidth(), p.getHeight(), p.getRotation().angle], [841.89, 595.28, 0]);
    assert.deepEqual(await layout(out.bytes), [
      [0, 1],
      [2, 0],
      [6, 3],
      [4, 5],
    ]);
    // The turned page stands as it did: its text runs down the sheet, not across.
    const pages = await textOf(out.bytes);
    const four = pages[3].runs.find((r) => r.str === 'Page 4');
    assert.ok(four && !four.upright, 'page 4 is still turned');
    assert.ok(pages[0].runs.find((r) => r.str === 'Page 1').upright);
    assert.equal(doc.getTitle(), 'Six pages', 'the title comes along');
    await page.locator('.cell img').nth(5).waitFor();
    await shot('booklet-1280', 1280);
    await shot('booklet-390', 390);
  },

  async 'the last page kept on the back, with fold marks'({ open, drop, check, save, assert, page }) {
    await open('/make-a-booklet');
    await drop('pdf4-six.pdf');
    await check('Keep the last page on the back', true);
    await check('Fold marks', true);
    await ready(page);
    const out = await save();
    assert.deepEqual(await layout(out.bytes), [
      [6, 1],
      [2, 0],
      [0, 3],
      [4, 5],
    ]);
    assert.match(await operators(out.bytes, 0), /\[2 2\] 0 d/, 'the fold is dashed');
    // Both choices are kept.
    await page.reload();
    await page.waitForSelector('main[data-ready]');
    assert.equal(await page.getByRole('switch', { name: /Fold marks/ }).getAttribute('aria-checked'), 'true');
  },

  async '4 per sheet on Letter, the shared page size, in reading order'({ open, drop, choose, save, assert, page, sees, shot }) {
    await open('/make-a-booklet');
    await drop('pdf4-six.pdf');
    await choose('Layout', '4 per sheet');
    await choose('Paper', 'A4');
    await choose('Paper', 'Letter');
    await sees('Every tool now makes Letter pages');
    await ready(page);
    const out = await save();
    assert.equal(out.name, 'pdf4-six-4-up.pdf');
    const doc = await PDFDocument.load(out.bytes);
    assert.deepEqual(
      doc.getPages().map((p) => [p.getWidth(), p.getHeight()]),
      [
        [612, 792],
        [612, 792],
      ],
    );
    assert.deepEqual(await layout(out.bytes, 4), [
      [1, 2, 3, 4],
      [5, 6, 0, 0],
    ]);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('fundus:shared') ?? '{}').pageSize), 'letter');
    await page.locator('.cell img').nth(5).waitFor();
    await shot('four-1280', 1280);
    await choose('Layout', '2 per sheet');
    await ready(page);
    const two = await save();
    assert.equal(two.name, 'pdf4-six-2-up.pdf');
    assert.deepEqual(await layout(two.bytes), [
      [1, 2],
      [3, 4],
      [5, 6],
    ]);
    assert.deepEqual([(await PDFDocument.load(two.bytes)).getPage(0).getWidth()], [792]);
  },

  async 'forty pages: ten sheets, the pages drawn as they come into view'(t) {
    const { open, drop, save, assert, page } = t;
    await samples(t);
    await open('/make-a-booklet');
    await drop('pdf-long.pdf');
    await ready(page);
    await page.getByText('10 sheets', { exact: true }).first().waitFor();
    assert.equal(await page.locator('.side').count(), 20);
    const out = await save();
    const doc = await PDFDocument.load(out.bytes);
    assert.equal(doc.getPageCount(), 20);
    const first = (await textOf(out.bytes))[0].runs.map((r) => [r.str, r.u < 0.5 ? 'left' : 'right']);
    assert.deepEqual(first, [
      ['Long 40', 'left'],
      ['Long 1', 'right'],
    ]);
  },

  async 'not a PDF, a locked one, one protected against changes: each says so'(t) {
    const { open, drop, sees } = t;
    await samples(t);
    await open('/make-a-booklet');
    await drop('notes.txt');
    await sees('notes.txt isn’t a PDF.');
    await drop('pdf-locked.pdf');
    await sees('pdf-locked.pdf is locked with a password');
    await drop('pdf-nochanges.pdf');
    await sees('pdf-nochanges.pdf is protected against changes');
  },

  async 'dropped on the home, it suggests a booklet for four pages and more'({ open, drop, page, sees }) {
    await open('/');
    await drop('pdf4-six.pdf');
    await sees('6 pages: print them as a booklet');
    await page.getByRole('link', { name: /Booklet/ }).first().click();
    await page.waitForSelector('main[data-tool="booklet"][data-ready]');
    await page.locator('.side').nth(3).waitFor();
  },

  async 'while the PDF is read it says so; the sheets, or the failure, take the line’s place; the sheets stay paper in the dark'(t) {
    const { open, page, assert } = t;
    await open('/make-a-booklet');
    await opensWithBusyLine(t, 'letter.pdf', '.sides .side');
    const { paper, ground } = await paperInDark(page, '.side');
    assert.equal(paper, 'rgb(255, 255, 255)');
    assert.notEqual(ground, paper, 'the page around it is dark');
  },

  async 'dark, at both widths'({ open, drop, page, shot }) {
    await open('/make-a-booklet');
    await shot('empty-390', 390);
    await drop('letter.pdf');
    await ready(page);
    await page.locator('.cell img').nth(2).waitFor();
    await shot('letter-1280', 1280);
    await shot('letter-390', 390);
  },

  async 'fits a phone'({ open, drop, choose, fitsPhone, page }) {
    await open('/make-a-booklet');
    await drop('pdf4-six.pdf');
    await choose('Layout', '4 per sheet');
    await ready(page);
    await fitsPhone();
  },

  async 'the sides open large as they’ll be printed, from the one clicked'({ open, drop, assert, page }) {
    await open('/make-a-booklet');
    await drop('pdf4-six.pdf');
    await ready(page);
    const first = await enlarged(page);
    assert.match(first.what, /1 of 4/);
    assert.ok(first.size[0] > first.size[1], `a sheet lies on its side: ${first.size}`);
    await page.locator('main .side').nth(2).click();
    await page.waitForFunction(() => /3 of 4/.test(document.querySelector('dialog.lightbox .what')?.textContent ?? ''));
    await page.waitForFunction(() => document.querySelector('dialog.lightbox img')?.naturalWidth > 0);
    await page.keyboard.press('Escape');
  },

  ...phoneTests('a long German file name fits a phone', async (t) => {
    await t.open('/make-a-booklet');
    await t.page.locator('input[type=file]').first().setInputFiles([await longNamed(t, 'pdf4-six.pdf', 'pdf', 'application/pdf')]);
    await ready(t.page);
    await t.fitsPhone();
  }),
};
