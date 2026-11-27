// F-207 Shrink a PDF, with the pdf4 samples: pdf4-photos.pdf (a 3840 px JPEG drawn 240 pt wide, one
// across the page, a grey one, and a 16-bit picture to leave alone), pdf4-png.pdf (Flate pictures:
// pdf-lib's embedPng, one with a soft mask, one behind PNG's Up predictor), pdf4-deep.pdf (a photo
// beside a 16-bit scan of about 960 KB nothing can shrink) and pdf4-text.pdf (no pictures at all).
// Each result is read back in node (pdf-lib: the pictures' dictionaries; pdf.js: the text) and every
// new JPEG is decoded by the browser.

import { readFile } from 'node:fs/promises';
import { PDFDocument, PDFName, PDFRawStream, PDFDict } from 'pdf-lib';
import { textOf } from './booklet.e2e.mjs';
import { samples, opensWithBusyLine, slowBitmaps } from './pdfimg.e2e.mjs';
import { enlarged, longNamed, phoneTests } from './preview.mjs';

/** Every picture in a PDF: its dictionary's say and its bytes. */
async function picturesOf(bytes) {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const out = [];
  const seen = new Set();
  for (const page of doc.getPages()) {
    const xobjects = page.node.Resources()?.lookupMaybe(PDFName.of('XObject'), PDFDict);
    for (const [, ref] of xobjects?.entries() ?? []) {
      const stream = doc.context.lookup(ref);
      if (!(stream instanceof PDFRawStream) || seen.has(ref.toString())) continue;
      seen.add(ref.toString());
      const d = stream.dict;
      const n = (key) => d.lookup(PDFName.of(key))?.asNumber?.();
      out.push({
        width: n('Width'),
        height: n('Height'),
        bits: n('BitsPerComponent'),
        filter: d.lookup(PDFName.of('Filter'))?.toString(),
        space: d.lookup(PDFName.of('ColorSpace'))?.toString(),
        smask: d.has(PDFName.of('SMask')),
        bytes: stream.contents,
      });
    }
  }
  return out;
}

/** The browser decodes a JPEG: its size, and the average colour of a block around (x, y). */
function decodeJpeg(page, jpg, at) {
  return page.evaluate(
    async ({ b64, at }) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }));
      const out = { width: bitmap.width, height: bitmap.height, rgb: null };
      if (at) {
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
        const g = canvas.getContext('2d');
        g.drawImage(bitmap, 0, 0);
        const d = g.getImageData(at[0] - 3, at[1] - 3, 7, 7).data;
        const sum = [0, 0, 0];
        for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += d[i + k];
        out.rgb = sum.map((v) => v / (d.length / 4));
      }
      return out;
    },
    { b64: Buffer.from(jpg).toString('base64'), at },
  );
}

const textsOf = async (bytes) => (await textOf(bytes)).map((p) => p.text);

async function ready(page) {
  await page.locator('button.save:not([disabled])').waitFor({ timeout: 40_000 });
}

export default {
  async 'photos at 150 dpi: far smaller, the same pages and text, every new picture readable'({ open, drop, save, assert, page, sees, shot, fixture, base }) {
    await open('/shrink-a-pdf');
    await drop('pdf4-photos.pdf');
    await sees('3 made smaller', 40_000);
    await sees('not 8 bits per colour');
    await sees('By the size each is drawn at on its page.');
    await ready(page);
    await page.locator('.frame img').waitFor();
    await shot('photos-1280', 1280);
    await shot('photos-390', 390);
    const original = new Uint8Array(await readFile(fixture('pdf4-photos.pdf')));
    const out = await save();
    assert.equal(out.name, 'pdf4-photos-smaller.pdf');
    assert.ok(out.bytes.length < original.length / 4, `${out.bytes.length} from ${original.length}`);
    assert.deepEqual(await textsOf(out.bytes), await textsOf(original), 'every page’s text as it was');
    const pictures = await picturesOf(out.bytes);
    assert.equal(pictures.length, 4);
    for (const p of pictures.filter((q) => q.filter === '/DCTDecode')) {
      const decoded = await decodeJpeg(page, p.bytes);
      assert.deepEqual([decoded.width, decoded.height], [p.width, p.height], 'the browser reads it, at the size the PDF says');
      assert.equal(p.space, '/DeviceRGB');
    }
    // The 3840 px photo drawn 240 pt wide: 500 px is 150 dpi.
    assert.ok(pictures.some((p) => p.width === 500 && p.height === 281 && p.filter === '/DCTDecode'));
    // 1600 px drawn 515 pt wide: 1073 px. The grey one, 1200 px drawn 300 pt: 625.
    assert.ok(pictures.some((p) => p.width === 1073 && p.height === 604));
    assert.ok(pictures.some((p) => p.width === 625 && p.height === 352));
    const deep = pictures.find((p) => p.bits === 16);
    assert.deepEqual([deep.width, deep.filter], [64, '/FlateDecode'], 'the 16-bit one as it was');
    assert.ok(base);
  },

  async 'Flate pictures: the predictor undone, the soft mask kept'({ open, drop, save, assert, page, sees, fixture }) {
    await open('/shrink-a-pdf');
    await drop('pdf4-png.pdf');
    await sees('3 made smaller', 40_000);
    await ready(page);
    const original = new Uint8Array(await readFile(fixture('pdf4-png.pdf')));
    const out = await save();
    assert.ok(out.bytes.length < original.length / 2, `${out.bytes.length} from ${original.length}`);
    assert.deepEqual(await textsOf(out.bytes), await textsOf(original));
    const pictures = await picturesOf(out.bytes);
    assert.ok(pictures.every((p) => p.filter === '/DCTDecode'), 'all three JPEGs now');
    const masked = pictures.find((p) => p.smask);
    assert.ok(masked, 'the soft mask is still there');
    assert.deepEqual([masked.width, masked.height], [500, 281], '640 px drawn 240 pt wide');
    // The gradient behind the Up predictor, read back: red follows x, green y (± its grain).
    const graded = pictures.find((p) => p.width === 600);
    const { rgb } = await decodeJpeg(page, graded.bytes, [300, 200]);
    assert.ok(Math.abs(rgb[0] - 127) < 14 && Math.abs(rgb[1] - 127) < 14 && Math.abs(rgb[2] - 209) < 14, `the middle: ${rgb.map(Math.round)}`);
    const corner = (await decodeJpeg(page, graded.bytes, [590, 390])).rgb;
    assert.ok(corner[0] > 220 && corner[1] > 220, `the far corner: ${corner.map(Math.round)}`);
  },

  async 'sharper or smaller: 300 dpi high against 72 dpi low, the choice kept'({ open, drop, choose, save, assert, page, sees }) {
    await open('/shrink-a-pdf');
    await drop('pdf4-photos.pdf');
    await choose('Resolution', '300 dpi');
    await choose('Quality', 'High');
    await sees('For a print shop.');
    await ready(page);
    const sharp = await save();
    await choose('Resolution', '72 dpi');
    await choose('Quality', 'Low');
    await sees('The smallest: soft when zoomed in.');
    await ready(page);
    const small = await save();
    assert.ok(small.bytes.length < sharp.bytes.length / 3, `${small.bytes.length} against ${sharp.bytes.length}`);
    const big = (await picturesOf(sharp.bytes)).find((p) => p.width === 1000);
    assert.ok(big, '240 pt at 300 dpi: 1000 px');
    assert.ok((await picturesOf(small.bytes)).some((p) => p.width === 240), '240 pt at 72 dpi: 240 px');
    await page.reload();
    await page.waitForSelector('main[data-ready]');
    assert.equal(await page.getByRole('radiogroup', { name: 'Resolution' }).getByRole('radio', { name: '72 dpi' }).getAttribute('aria-checked'), 'true');
  },

  async 'to a size: under 500 KB; out of reach, it says so; already under, it stays'({ open, drop, choose, save, assert, page, sees }) {
    await open('/shrink-a-pdf');
    await choose('Shrink', 'To a size');
    await drop('pdf4-photos.pdf');
    await choose('At most', '500 KB');
    await sees(/At \d+ dpi, quality \d+\./, 60_000);
    await ready(page);
    const out = await save();
    assert.ok(out.bytes.length <= 500_000, `${out.bytes.length}`);
    // A 16-bit scan of 960 KB that nothing can touch.
    await drop('pdf4-deep.pdf');
    await sees('Can’t get it under 500 KB: this is the smallest, at 72 dpi.', 60_000);
    await ready(page);
    const deep = await save();
    assert.ok(deep.bytes.length > 500_000 && deep.bytes.length < 1_300_000, `${deep.bytes.length}`);
    await choose('At most', '2 MB');
    await sees('Already under 2 MB: it stays as it is.');
    assert.equal(await page.locator('button.save').isDisabled(), true);
  },

  async 'to a size, cancelled: the search stops, the PDF and the size stay; Shrink it goes on'(t) {
    const { open, drop, choose, save, assert, page, sees, shot, fitsPhone } = t;
    // Each photo takes a moment longer, so the search is still on when Cancel is tapped.
    await slowBitmaps(page, 600);
    await open('/shrink-a-pdf');
    await choose('Shrink', 'To a size');
    await choose('At most', '500 KB');
    await drop('pdf4-photos.pdf');
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await sees('Stopped.');
    await page.waitForTimeout(800);
    assert.equal(await page.getByText(/Trying \d+ dpi|Reading the photos/).count(), 0, 'nothing goes on after Cancel');
    assert.equal(await page.getByRole('alert').count(), 0, 'Cancel is no failure');
    assert.equal(await page.locator('button.save').isDisabled(), true);
    await page.getByText('pdf4-photos.pdf').first().waitFor();
    assert.equal(await page.getByRole('radio', { name: '500 KB' }).getAttribute('aria-checked'), 'true');
    await shot('stopped-390', 390);
    await fitsPhone();
    // By resolution still works at once, and back on To a size it stays stopped until asked.
    await choose('Shrink', 'By resolution');
    await sees(/Photo \d+ of \d+…|Reading the photos…/);
    assert.equal(await page.getByRole('button', { name: 'Cancel', exact: true }).count(), 0, 'by resolution there’s no search to cancel');
    await choose('Shrink', 'To a size');
    await sees('Stopped.');
    await page.evaluate(() => (window.__slow = 0));
    await page.getByRole('button', { name: 'Shrink it', exact: true }).click();
    await sees(/At \d+ dpi, quality \d+\./, 60_000);
    await ready(page);
    const out = await save();
    assert.ok(out.bytes.length <= 500_000, `${out.bytes.length}`);
  },

  async 'while the PDF is read it says so; the photos, or the failure, take the line’s place'(t) {
    await t.open('/shrink-a-pdf');
    await opensWithBusyLine(t, 'letter.pdf', 'text=3 pages ·');
  },

  async 'no photos: the original kept, nothing to save'({ open, drop, assert, page, sees }) {
    await open('/shrink-a-pdf');
    await drop('pdf4-text.pdf');
    await sees(/No photos in here/);
    assert.equal(await page.locator('.frame').count(), 0);
    if (await page.getByText('the original is kept').count()) assert.equal(await page.locator('button.save').isDisabled(), true);
  },

  async 'before and after, photo by photo, by keys too'({ open, drop, assert, page, sees }) {
    await open('/shrink-a-pdf');
    await drop('pdf4-photos.pdf');
    await sees('Photo 1 of 3', 40_000);
    const img = page.locator('.frame img');
    const natural = () => img.evaluate((el) => (el.complete && el.naturalWidth) || new Promise((r) => el.addEventListener('load', () => r(el.naturalWidth), { once: true })));
    // The biggest saving first: the 3840 px photo, 500 px now.
    assert.equal(await natural(), 500);
    await page.getByRole('radiogroup', { name: 'Show' }).getByRole('radio', { name: 'Before' }).click();
    await page.waitForFunction(() => document.querySelector('.frame img')?.naturalWidth === 3840);
    await sees('3,840 × 2,160 px');
    // Arrow keys move the choice back.
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction(() => document.querySelector('.frame img')?.naturalWidth === 500);
    await page.getByRole('button', { name: 'Next photo' }).click();
    await sees('Photo 2 of 3');
    await page.getByRole('button', { name: 'Next photo' }).click();
    await sees('Photo 3 of 3');
    assert.equal(await page.getByRole('button', { name: 'Next photo' }).isDisabled(), true);
  },

  async 'not a PDF, a locked one, one protected against changes: each says so'(t) {
    const { open, drop, sees } = t;
    await samples(t);
    await open('/shrink-a-pdf');
    await drop('notes.txt');
    await sees('notes.txt isn’t a PDF.');
    await drop('pdf-locked.pdf');
    await sees('pdf-locked.pdf is locked with a password');
    await drop('pdf-nochanges.pdf');
    await sees('pdf-nochanges.pdf is protected against changes');
  },

  async 'dropped on the home, a big PDF is offered smaller'({ open, drop, page, sees }) {
    await open('/');
    await drop('pdf4-photos.pdf');
    await sees('2.4 MB: make it smaller');
    await page.getByRole('link', { name: /Shrink a PDF/ }).first().click();
    await page.waitForSelector('main[data-tool="pdfshrink"][data-ready]');
    await sees('3 made smaller', 40_000);
  },

  async 'dark, at both widths'({ open, drop, page, shot, sees }) {
    await open('/shrink-a-pdf');
    await shot('empty-390', 390);
    await drop('pdf4-png.pdf');
    await sees('3 made smaller', 40_000);
    await page.locator('.frame img').waitFor();
    await shot('png-1280', 1280);
    await shot('png-390', 390);
  },

  async 'fits a phone'({ open, drop, page, fitsPhone, sees, choose }) {
    await open('/shrink-a-pdf');
    await drop('pdf4-photos.pdf');
    await sees('3 made smaller', 40_000);
    await page.locator('.frame img').waitFor();
    await choose('Shrink', 'To a size');
    await fitsPhone();
  },

  async 'the photo shown opens large, before and after of each a step apart'({ open, drop, assert, page, sees }) {
    await open('/shrink-a-pdf');
    await drop('pdf4-photos.pdf');
    await sees('3 made smaller', 40_000);
    await page.locator('.frame img').waitFor();
    const after = await enlarged(page);
    assert.match(after.what, /2 of 6/);
    assert.match(after.what, /After · Photo 1 of 3/);
    await page.locator('main .frame').click();
    await page.locator('dialog.lightbox img').waitFor();
    await page.keyboard.press('ArrowLeft');
    await page.waitForFunction(() => /Before · Photo 1 of 3/.test(document.querySelector('dialog.lightbox .what')?.textContent ?? ''));
    await page.waitForFunction(() => document.querySelector('dialog.lightbox img')?.naturalWidth > 0);
    const before = await page.locator('dialog.lightbox img').evaluate((img) => img.naturalWidth);
    assert.ok(before > after.size[0], `before ${before} px is larger than after ${after.size[0]} px`);
    await page.keyboard.press('Escape');
  },

  ...phoneTests('a long German file name fits a phone', async (t) => {
    await t.open('/shrink-a-pdf');
    await t.page.locator('input[type=file]').first().setInputFiles([await longNamed(t, 'pdf4-photos.pdf', 'pdf', 'application/pdf')]);
    await t.page.locator('.frame img').waitFor({ timeout: 40_000 });
    await t.page.locator('button.save:not([disabled])').waitFor({ timeout: 40_000 });
    await t.fitsPhone();
  }),
};
