// F-404 Redact a PDF, with pdf4-personal.pdf: a tenancy agreement naming Erika Mustermann (twice on
// page 1, once on the turned page 3; "Mustermannweg 5" as her street), her IBAN and her date of birth,
// with her name in the file's title, author and XMP; page 2 names nobody. Each output is read back in
// node with pdf.js (what text is left), with pdf-lib (what the file still carries) and, in the
// browser, by decoding the rebuilt page and looking under the box.

import { PDFDocument, PDFName, PDFRawStream } from 'pdf-lib';
import { textOf } from './booklet.e2e.mjs';
import { samples, opensWithBusyLine, paperInDark } from './pdfimg.e2e.mjs';
import { enlarged, longNamed, phoneTests } from './preview.mjs';

/** The picture a rebuilt page is: its JPEG bytes and pixel size. */
async function pictureOf(bytes, n) {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const xobjects = doc.getPage(n).node.Resources().lookup(PDFName.of('XObject'));
  const keys = xobjects?.keys() ?? [];
  if (keys.length !== 1) return null;
  const stream = doc.context.lookup(xobjects.get(keys[0]));
  if (!(stream instanceof PDFRawStream)) return null;
  return { jpg: stream.contents, width: stream.dict.get(PDFName.of('Width')).asNumber(), height: stream.dict.get(PDFName.of('Height')).asNumber(), filter: stream.dict.get(PDFName.of('Filter'))?.toString() };
}

/** How dark a part of a JPEG is, 0 (black) to 255 (white), decoded by the browser. */
function brightness(page, jpg, [u0, v0, u1, v1]) {
  return page.evaluate(
    async ({ b64, box }) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }));
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const g = canvas.getContext('2d');
      g.drawImage(bitmap, 0, 0);
      const [x, y] = [Math.round(box[0] * bitmap.width), Math.round(box[1] * bitmap.height)];
      const data = g.getImageData(x, y, Math.max(1, Math.round((box[2] - box[0]) * bitmap.width)), Math.max(1, Math.round((box[3] - box[1]) * bitmap.height))).data;
      let sum = 0;
      for (let i = 0; i < data.length; i += 4) sum += (data[i] + data[i + 1] + data[i + 2]) / 3;
      return sum / (data.length / 4);
    },
    { b64: Buffer.from(jpg).toString('base64'), box: [u0, v0, u1, v1] },
  );
}

/** The A4 sample's points as fractions of its page: (x, y from the bottom) → (u, v from the top). */
const at = (x, y) => [x / 595.28, (841.89 - y) / 841.89];

async function ready(page) {
  await page.locator('button.save:not([disabled])').waitFor({ timeout: 30_000 });
}

async function find(page, words) {
  await page.getByLabel('Find in the PDF').fill(words);
  await page.getByLabel('Find in the PDF').press('Enter');
}

export default {
  async 'found by a word: every “Mustermann” blacked out for real, page 2 untouched'({ open, drop, save, assert, page, sees, shot }) {
    await open('/redact-a-pdf');
    await drop('pdf4-personal.pdf');
    await find(page, 'Mustermann');
    // Whole words: her name three times, not her street.
    await sees('3 of 3 blacked out');
    await ready(page);
    await page.locator('.paper img').nth(1).waitFor();
    await shot('found-1280', 1280);
    await shot('found-390', 390);
    const out = await save();
    assert.equal(out.name, 'pdf4-personal-redacted.pdf');
    const pages = await textOf(out.bytes);
    assert.equal(pages.length, 3);
    assert.equal(pages[0].text, '', 'page 1 is a picture: no text left');
    assert.equal(pages[2].text, '', 'page 3 too');
    assert.ok(pages[1].text.includes('The tenant pays the rent on the first day of each month.'), 'page 2 keeps its text');
    assert.ok(!pages.some((p) => /mustermann/i.test(p.text)), 'the name is nowhere in the text');
    // The turned page is rebuilt as it shows: landscape, upright.
    assert.deepEqual([Math.round(pages[2].width), Math.round(pages[2].height), pages[2].rotation], [842, 595, 0]);
    // Nothing of the old file's details.
    const raw = Buffer.from(out.bytes).toString('latin1');
    assert.ok(!/\/Info\b/.test(raw), 'no Info dictionary');
    assert.ok(!/\/Metadata\b/.test(raw), 'no XMP');
    assert.ok(!/Mustermann|Tenancy/.test(raw), 'the name isn’t in the bytes');
    // Under the box, black; beside it, paper. "Erika Mustermann" stands at x 130–239, baseline 700.
    const pic = await pictureOf(out.bytes, 0);
    assert.equal(pic.filter, '/DCTDecode');
    assert.deepEqual([pic.width, pic.height], [1654, 2339], '200 dpi');
    const [u0, v0] = at(170, 708);
    const [u1, v1] = at(236, 702);
    assert.ok((await brightness(page, pic.jpg, [u0, v0, u1, v1])) < 20, 'the surname is under solid black');
    const [w0, x0] = at(380, 760);
    const [w1, x1] = at(560, 740);
    assert.ok((await brightness(page, pic.jpg, [w0, x0, w1, x1])) > 235, 'the paper beside it is white');
  },

  async 'the IBAN typed without spaces, a box drawn and moved with the mouse, at 300 dpi'({ open, drop, choose, save, assert, page, sees }) {
    await open('/redact-a-pdf');
    await drop('pdf4-personal.pdf');
    await choose('Pictures', '300 dpi');
    await find(page, 'DE89370400440532013000');
    await sees('1 of 1 blacked out');
    // Draw a box over page 2's first line ("The tenant pays …", baseline 710, 12 pt).
    // Scrolled so the line is mid-screen, clear of the sticky bars at the top.
    const paper = page.locator('.paper').nth(1);
    await paper.evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY + el.clientHeight * 0.15 - innerHeight / 2));
    const r = await paper.boundingBox();
    const xy = ([u, v]) => [r.x + u * r.width, r.y + v * r.height];
    await page.mouse.move(...xy(at(55, 722)));
    await page.mouse.down();
    await page.mouse.move(...xy(at(330, 705)), { steps: 6 });
    await page.mouse.up();
    const box = page.locator('.paper').nth(1).locator('[data-box]');
    await box.waitFor();
    // Moved down a line (19.2 pt), by its middle: over "Pets are allowed …" now.
    const b = await box.boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2 + (19.2 / 841.89) * r.height, { steps: 5 });
    await page.mouse.up();
    await sees('2 boxes');
    await ready(page);
    const out = await save();
    const pages = await textOf(out.bytes);
    assert.equal(pages[0].text, '');
    assert.equal(pages[1].text, '', 'page 2 has a box now: a picture');
    assert.ok(pages[2].text.includes('Inventory list'), 'page 3 stays as it is, its text with it');
    assert.ok(pages[2].text.includes('Mustermann'), 'nothing was searched for there');
    const pic = await pictureOf(out.bytes, 1);
    assert.deepEqual([pic.width, pic.height], [2480, 3508], '300 dpi');
    assert.ok((await brightness(page, pic.jpg, [...at(62, 697), ...at(300, 692)])) < 20, 'the box went down a line, to "Pets are allowed"');
    assert.ok((await brightness(page, pic.jpg, [...at(62, 717), ...at(300, 709)])) > 150, 'the line it left is readable: dark letters on white');
  },

  async 'whole words off: the street too; a find turned off stays as it is'({ open, drop, check, save, assert, page, sees }) {
    await open('/redact-a-pdf');
    await drop('pdf4-personal.pdf');
    await check('Whole words only', false);
    await find(page, 'mustermann');
    await sees('4 of 4 blacked out');
    // Leave the annex on page 3 as it is.
    await page.getByRole('switch', { name: /^Page 3/ }).click();
    await sees('3 of 4 blacked out');
    await ready(page);
    const pages = await textOf((await save()).bytes);
    assert.equal(pages[0].text, '');
    assert.ok(pages[2].text.includes('Annex for Erika Mustermann'), 'page 3 untouched');
    // The choice is kept; the words searched are not.
    await page.reload();
    await page.waitForSelector('main[data-ready]');
    await drop('pdf4-personal.pdf');
    assert.equal(await page.getByLabel('Find in the PDF').inputValue(), '');
    assert.equal(await page.getByRole('switch', { name: /Whole words only/ }).getAttribute('aria-checked'), 'false');
  },

  async 'by keys: a box added, moved, resized and removed'({ open, drop, assert, page, sees }) {
    await open('/redact-a-pdf');
    await drop('pdf4-personal.pdf');
    await page.getByRole('button', { name: 'Add a box' }).first().click();
    const box = page.locator('[data-box]');
    await box.waitFor();
    assert.equal(await page.evaluate(() => document.activeElement?.hasAttribute('data-box')), true, 'the new box has the focus');
    const left = async () => parseFloat(await box.evaluate((el) => el.style.left));
    const width = async () => parseFloat(await box.evaluate((el) => el.style.width));
    const [l0, w0] = [await left(), await width()];
    await page.keyboard.press('Shift+ArrowRight');
    assert.ok(Math.abs((await left()) - l0 - 5) < 0.01, 'Shift and an arrow: 5 % across');
    await page.keyboard.press('Alt+ArrowRight');
    assert.ok(Math.abs((await width()) - w0 - 0.5) < 0.01, 'Alt and an arrow: half a percent wider');
    await sees('1 box');
    await page.keyboard.press('Delete');
    await sees('No boxes yet');
    await page.keyboard.press('Control+z');
    await page.getByRole('button', { name: 'Undo' }).click();
    await sees('1 box');
  },

  async 'a scan has no text to search: it says so, and a drawn box still works'({ open, drop, page, sees, save, assert }) {
    await open('/redact-a-pdf');
    await drop('pdf4-scan.pdf');
    await find(page, 'anything');
    await sees('This PDF has no text to search');
    await page.getByRole('button', { name: 'Add a box' }).click();
    await ready(page);
    const out = await save();
    assert.equal((await PDFDocument.load(out.bytes)).getPageCount(), 1);
  },

  async 'Cancel stops the rebuild, keeps the PDF and the boxes; Redact it, or a change, goes on'(t) {
    const { open, drop, choose, assert, page, sees, shot, fitsPhone } = t;
    await samples(t);
    await open('/redact-a-pdf');
    await choose('Pictures', '300 dpi');
    await drop('pdf-long.pdf');
    await find(page, 'Long');
    await sees('40 of 40 blacked out');
    await page.getByText(/Rebuilding page \d+ of 40/).waitFor();
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await sees('Stopped.');
    await page.waitForTimeout(500);
    assert.equal(await page.getByText(/Rebuilding page/).count(), 0, 'nothing is rebuilt after Cancel');
    assert.equal(await page.getByRole('alert').count(), 0, 'Cancel is no failure');
    assert.equal(await page.locator('button.save').isDisabled(), true);
    await sees('40 of 40 blacked out');
    assert.equal(await page.getByRole('radio', { name: '300 dpi' }).getAttribute('aria-checked'), 'true');
    await shot('stopped-1280', 1280);
    await fitsPhone();
    // Asked again, it goes on, and stops again.
    await page.getByRole('button', { name: 'Redact it', exact: true }).click();
    await page.getByText(/Rebuilding page \d+ of 40/).waitFor();
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await sees('Stopped.');
    // A box turned off is a change: it starts again by itself.
    await page.locator('.term summary b').click();
    await page.getByRole('switch', { name: /^Page 1\b/ }).click();
    await sees('39 of 40 blacked out');
    await page.getByText(/Rebuilding page \d+ of 39/).waitFor();
  },

  async 'while the PDF is read it says so; the pages, or the failure, take the line’s place; the pages stay paper in the dark'(t) {
    const { open, page, assert } = t;
    await open('/redact-a-pdf');
    await opensWithBusyLine(t, 'pdf4-personal.pdf', '.pages .paper');
    const { paper, ground } = await paperInDark(page, '.paper');
    assert.equal(paper, 'rgb(255, 255, 255)');
    assert.notEqual(ground, paper);
  },

  async 'not a PDF, a locked one, one protected against changes: each says so'(t) {
    const { open, drop, sees } = t;
    await samples(t);
    await open('/redact-a-pdf');
    await drop('notes.txt');
    await sees('notes.txt isn’t a PDF.');
    await drop('pdf-locked.pdf');
    await sees('pdf-locked.pdf is locked with a password');
    await drop('pdf-nochanges.pdf');
    await sees('pdf-nochanges.pdf is protected against changes');
  },

  async 'dark, at both widths'({ open, drop, page, shot, sees }) {
    await open('/redact-a-pdf');
    await shot('empty-390', 390);
    await drop('pdf4-personal.pdf');
    await find(page, 'Erika Mustermann');
    await sees('3 of 3 blacked out');
    await page.getByRole('button', { name: 'Add a box' }).first().click();
    await page.locator('.paper img').first().waitFor();
    await shot('ready-1280', 1280);
    await shot('ready-390', 390);
  },

  async 'fits a phone'({ open, drop, page, fitsPhone, sees }) {
    await open('/redact-a-pdf');
    await drop('pdf4-personal.pdf');
    await find(page, 'DE89 3704');
    await sees('1 of 1 blacked out');
    // A box at the right edge, chosen: its corner reaches past the page.
    await page.getByRole('button', { name: 'Add a box' }).first().click();
    await page.keyboard.press('Shift+ArrowRight');
    await page.keyboard.press('Shift+ArrowRight');
    await page.keyboard.press('Shift+ArrowRight');
    await page.keyboard.press('Shift+ArrowRight');
    await fitsPhone();
  },

  async 'a page opens large from its head; once rebuilt, blacked out'({ open, drop, page, sees, assert }) {
    await open('/redact-a-pdf');
    await drop('pdf4-personal.pdf');
    const plain = await enlarged(page, 0);
    assert.match(plain.what, /1 of \d+/);
    assert.equal(Math.max(...plain.size), 2000);
    await find(page, 'DE89 3704');
    await sees('1 of 1 blacked out');
    await page.locator('button.save:not([disabled])').waitFor();
    const done = await enlarged(page, 0);
    assert.match(done.what, /Page 1 of/);
  },

  ...phoneTests('a long German file name fits a phone', async (t) => {
    await t.open('/redact-a-pdf');
    await t.page.locator('input[type=file]').first().setInputFiles([await longNamed(t, 'pdf4-personal.pdf', 'pdf', 'application/pdf')]);
    await t.page.locator('main input[type=search]').fill('DE89 3704');
    await t.page.locator('main input[type=search]').press('Enter');
    await t.page.locator('button.save:not([disabled])').waitFor();
    await t.fitsPhone();
  }),
};
