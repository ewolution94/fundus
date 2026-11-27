// F-205 Stamp a PDF, with letter.pdf (3 pages saying "Letter 1" …, the last turned 90°). Each output
// is read back with pdf.js in node: where every number, stamp and line stands on the page as shown,
// at what angle, and that the pages' own text is still there.

import { PDFDocument, PDFName } from 'pdf-lib';
import { textOf } from './booklet.e2e.mjs';
import { samples, opensWithBusyLine, paperInDark } from './pdfimg.e2e.mjs';
import { enlarged, longNamed, phoneTests } from './preview.mjs';

const near = (assert, a, b, what, eps = 0.5) => assert.ok(Math.abs(a - b) < eps, `${what}: ${a} vs ${b}`);
const run = (page, str) => page.runs.find((r) => r.str === str);

async function ready(page) {
  await page.locator('button.save:not([disabled])').waitFor();
}

export default {
  async 'numbers bottom right, "3 / 3" upright in the corner of the turned page too'({ open, drop, choose, save, assert, page, shot }) {
    await open('/stamp-a-pdf');
    await drop('letter.pdf');
    await choose('Where the numbers go', 'Bottom right');
    await ready(page);
    const out = await save();
    assert.equal(out.name, 'letter-stamped.pdf');
    const pages = await textOf(out.bytes);
    assert.equal(pages.length, 3);
    assert.deepEqual(
      pages.map((p) => p.rotation),
      [0, 0, 90],
      'the turn stays',
    );
    pages.forEach((p, i) => {
      const n = run(p, `${i + 1} / 3`);
      assert.ok(n, `page ${i + 1} has its number`);
      assert.ok(n.upright, `page ${i + 1}: upright as shown`);
      assert.ok(n.u > 0.85 && n.v > 0.93, `page ${i + 1}: bottom right (${n.u.toFixed(3)}, ${n.v.toFixed(3)})`);
      assert.ok(run(p, `Letter ${i + 1}`), 'its own text is still there');
    });
    // 10 mm from the bottom edge of the page as shown (842 × 595 on the turned one).
    near(assert, (1 - run(pages[2], '3 / 3').v) * pages[2].height, 28.35, 'bottom margin');
    await page.locator('.page img').waitFor();
    await shot('numbers-1280', 1280);
    await shot('numbers-390', 390);
  },

  async 'a red stamp across every page, corner to corner, see-through'({ open, drop, check, choose, save, assert, page, shot }) {
    await open('/stamp-a-pdf');
    await drop('letter.pdf');
    await check('Page numbers', false);
    await check('A stamp on every page', true);
    await choose('Stamp', 'COPY');
    await choose('Strength', '40 %');
    await ready(page);
    const out = await save();
    const pages = await textOf(out.bytes);
    for (const p of pages) {
      const s = run(p, 'COPY');
      assert.ok(s, 'COPY on every page');
      // Rising from bottom left to top right on the page as shown: its own diagonal.
      near(assert, s.angle, (Math.atan2(p.height, p.width) * 180) / Math.PI, `angle on the ${p.width} × ${p.height} page`, 0.01);
      assert.ok(!p.runs.some((r) => /^\d+ \/ 3$/.test(r.str)), 'no numbers');
    }
    const doc = await PDFDocument.load(out.bytes);
    const states = doc.getPage(0).node.Resources().lookup(PDFName.of('ExtGState'));
    const alphas = states.keys().map((k) => states.lookup(k).get(PDFName.of('ca'))?.toString());
    assert.ok(alphas.includes('0.4'), `the fill is 40 % (${alphas})`);
    await page.locator('.page img').waitFor();
    assert.equal(await page.locator('.page svg text').first().textContent(), 'COPY', 'the preview shows it');
    await shot('stamp-1280', 1280);
    await choose('Placed', 'In a frame');
    await page.getByRole('combobox', { name: 'Page' }).selectOption({ label: 'Page 3 of 3' });
    await page.locator('.page img').waitFor();
    await shot('frame-turned-390', 390);
    await ready(page);
    const framed = await textOf((await save()).bytes);
    const c = run(framed[2], 'COPY');
    assert.ok(c.upright && c.u > 0.75 && c.v < 0.15, `in the top right frame of the turned page (${c.u.toFixed(2)}, ${c.v.toFixed(2)})`);
  },

  async 'first page left out, start at 0, "Page 1 of 2", a line with the date at the top'({ open, drop, choose, check, fill, save, assert, page, sees }) {
    await open('/stamp-a-pdf');
    await drop('letter.pdf');
    await choose('Format', 'Page 3 of 9');
    await fill('The first page counts as', '0');
    await check('Not on the first page', true);
    await sees('It still counts: the second page says 1.');
    await check('A line at the top or bottom', true);
    await fill('Text for the line', 'Contract → v2');
    await sees('Left out: →. The PDF’s standard font can’t write them.');
    await choose('Where the line goes', 'Top centre');
    await ready(page);
    const pages = await textOf((await save()).bytes);
    const date = new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(new Date());
    assert.ok(!pages[0].runs.some((r) => r.str.startsWith('Page ')), 'nothing on the first page');
    assert.ok(run(pages[1], 'Page 1 of 2'));
    assert.ok(run(pages[2], 'Page 2 of 2'));
    for (const p of pages) {
      const line = run(p, `Contract v2 · ${date}`);
      assert.ok(line, `the line, the arrow left out: ${p.runs.map((r) => r.str).join(' | ')}`);
      assert.ok(line.upright && line.v < 0.07 && line.u > 0.2 && line.u < 0.5, `at the top, centred (${line.u.toFixed(2)}, ${line.v.toFixed(2)})`);
    }
  },

  async 'the line and the numbers in one spot share it; an own stamp'({ open, drop, check, choose, fill, save, assert, page, sees }) {
    await open('/stamp-a-pdf');
    await drop('letter.pdf');
    await check('A line at the top or bottom', true);
    await check('With today’s date', false);
    await fill('Text for the line', 'Annex B');
    await choose('Where the line goes', 'Bottom centre');
    await check('A stamp on every page', true);
    await choose('Stamp', 'Own');
    await fill('Your stamp', 'Łódź only');
    await sees('Left out: Ł.');
    await ready(page);
    const pages = await textOf((await save()).bytes);
    // pdf.js reads the two spaces around the dot as one.
    assert.ok(run(pages[0], 'Annex B · 1 / 3'), pages[0].runs.map((r) => r.str).join(' | '));
    assert.ok(run(pages[0], 'ódz only'));
  },

  async 'not a PDF, a locked one, one protected against changes: each says so'(t) {
    const { open, drop, sees } = t;
    await samples(t);
    await open('/stamp-a-pdf');
    await drop('notes.txt');
    await sees('notes.txt isn’t a PDF.');
    await drop('pdf-locked.pdf');
    await sees('pdf-locked.pdf is locked with a password');
    await drop('pdf-nochanges.pdf');
    await sees('pdf-nochanges.pdf is protected against changes');
  },

  async 'while the PDF is read it says so; the page, or the failure, takes the line’s place; the page stays paper in the dark'(t) {
    const { open, page, assert } = t;
    await open('/stamp-a-pdf');
    await opensWithBusyLine(t, 'letter.pdf', 'figure.page');
    const { paper, ground } = await paperInDark(page, 'figure.page');
    assert.equal(paper, 'rgb(255, 255, 255)');
    assert.notEqual(ground, paper);
  },

  async 'dark, at both widths, every control open'({ open, drop, check, page, shot }) {
    await open('/stamp-a-pdf');
    await shot('empty-390', 390);
    await drop('letter.pdf');
    await check('A stamp on every page', true);
    await check('A line at the top or bottom', true);
    await ready(page);
    await page.locator('.page img').waitFor();
    await shot('all-1280', 1280);
    await shot('all-390', 390);
  },

  async 'fits a phone'({ open, drop, check, fitsPhone, page }) {
    await open('/stamp-a-pdf');
    await drop('letter.pdf');
    await check('A stamp on every page', true);
    await check('A line at the top or bottom', true);
    await ready(page);
    await fitsPhone();
  },

  async 'the page opens large, stamped, the pages a set'({ open, drop, assert, page }) {
    await open('/stamp-a-pdf');
    await drop('letter.pdf');
    await ready(page);
    const first = await enlarged(page);
    assert.match(first.what, /1 of 3/);
    assert.equal(Math.max(...first.size), 2000);
    await page.getByRole('button', { name: 'Next page' }).click();
    await page.locator('main figure.page').click();
    await page.waitForFunction(() => /2 of 3/.test(document.querySelector('dialog.lightbox .what')?.textContent ?? ''));
    await page.keyboard.press('Escape');
  },

  ...phoneTests('a long German file name fits a phone', async (t) => {
    await t.open('/stamp-a-pdf');
    await t.page.locator('input[type=file]').first().setInputFiles([await longNamed(t, 'letter.pdf', 'pdf', 'application/pdf')]);
    await ready(t.page);
    await t.fitsPhone();
  }),
};
