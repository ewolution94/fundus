// F-113 Upscale a photo: the model downloads on a tap (only GETs of its own /models/ files), then a
// small photo comes out 4× and 2× the size, checked in the saved bytes; transparency stays; a photo
// over 1024 px waits for the go to work on a copy, and Cancel stops it between tiles; the place goes
// by default and stays when asked; ONNX Runtime runs on threads where the page is cross-origin
// isolated; Settings lists the download and Remove takes it away again.

import { readMeta } from '../../src/lib/exif.ts';
import { dimensions, sniff } from '../../src/lib/files.ts';
import { filesFor } from '../../shared/models.mjs';
import { enlarged, longNamed, phoneTests } from './preview.mjs';

const PATH = '/upscale-a-photo';

/** A fresh context has nothing kept: tap Download and wait for the tool. Returns the requests it made. */
async function download(page) {
  const seen = [];
  // http(s) only: WebKit reports the page's own blob: URLs as requests too.
  const on = (r) => /^https?:/.test(r.url()) && seen.push(`${r.method()} ${new URL(r.url()).pathname}`);
  page.on('request', on);
  await page.getByRole('button', { name: /^Download / }).click();
  await page.locator('input[type=file]').first().waitFor({ state: 'attached', timeout: 60_000 });
  page.off('request', on);
  return seen;
}

/**
 * After a reload: true when the tool is back. Playwright's WebKit loses Cache Storage at the first
 * reload (a bare page shows it: what's put after it isn't kept either; Safari keeps it), so there the
 * download gate comes back and can't be passed: false, and the test checks what was remembered.
 */
async function reloaded(page, engine) {
  await page.reload();
  await page.waitForSelector('main[data-ready]');
  await page.locator('input[type=file], button:text-matches("^Download ")').first().waitFor({ state: 'attached', timeout: 30_000 });
  if (await page.locator('input[type=file]').count()) return true;
  if (engine !== 'webkit') throw new Error('The download was gone after a reload');
  return false;
}

/** Alpha at points given as shares of the width and height, and the size, from a PNG's bytes. */
async function alphaAt(page, bytes, points) {
  return page.evaluate(
    async ({ b64, points }) => {
      const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const bmp = await createImageBitmap(new Blob([bin]), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      const c = new OffscreenCanvas(bmp.width, bmp.height);
      const g = c.getContext('2d');
      g.drawImage(bmp, 0, 0);
      const d = g.getImageData(0, 0, bmp.width, bmp.height).data;
      return points.map(([x, y]) => d[(Math.floor(y * (bmp.height - 1)) * bmp.width + Math.floor(x * (bmp.width - 1))) * 4 + 3]);
    },
    { b64: Buffer.from(bytes).toString('base64'), points },
  );
}

export default {
  async 'downloads only its own files, then 4× of a small photo on threads'({ open, drop, save, assert, page, sees, shot }) {
    await open(PATH);
    await sees('One download first');
    await shot('download-1280', 1280);
    const requests = await download(page);
    const wanted = filesFor('upscale').map((f) => `GET ${f.path}`);
    assert.deepEqual(requests.filter((r) => r.includes('/models/')).sort(), [...wanted].sort(), 'each of its files once');
    assert.deepEqual(requests.filter((r) => !r.startsWith('GET /models/')), [], 'nothing but its own /models/ files');
    await drop('models-small.jpg');
    const out = await save({ timeout: 90_000 });
    assert.equal(out.name, 'models-small-4x.jpg');
    assert.equal(sniff(out.bytes), 'jpeg');
    assert.deepEqual(dimensions(out.bytes), { width: 960, height: 540 });
    await sees('960 × 540');
    assert.equal(await page.evaluate(() => crossOriginIsolated), true, 'cross-origin isolated');
    const took = await page.locator('.took').innerText();
    const threads = Number(took.match(/on (\d+) threads?/)?.[1]);
    assert.ok(threads > 1, `ran on ${threads} threads: ${took}`);
    await shot('result-1280', 1280);
    await page.getByRole('radio', { name: 'Before', exact: true }).click();
    await shot('before-1280', 1280);
  },

  async '2× is the 4× result halved, without a second run'({ open, drop, save, choose, assert, page, engine }) {
    await open(PATH);
    await download(page);
    await drop('models-small.jpg');
    const four = await save({ timeout: 90_000 });
    assert.deepEqual(dimensions(four.bytes), { width: 960, height: 540 });
    await choose('Bigger by', '2×');
    const two = await save({ timeout: 30_000 });
    assert.equal(two.name, 'models-small-2x.jpg');
    assert.deepEqual(dimensions(two.bytes), { width: 480, height: 270 });
    assert.equal(await page.locator('progress').count(), 0, 'no tiles again');
    // Remembered.
    if (!(await reloaded(page, engine))) {
      assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('fundus:tool:upscale') ?? '{}').factor), 2);
      return;
    }
    assert.equal(await page.getByRole('radiogroup', { name: 'Bigger by' }).getByRole('radio', { name: '2×' }).getAttribute('aria-checked'), 'true');
  },

  async 'transparency stays: clear where it was, solid in the middle'({ open, drop, save, assert, page }) {
    await open(PATH);
    await download(page);
    await drop('models-alpha.png');
    const out = await save({ timeout: 90_000 });
    assert.equal(out.name, 'models-alpha-4x.png');
    assert.equal(sniff(out.bytes), 'png');
    assert.deepEqual(dimensions(out.bytes), { width: 480, height: 360 });
    const [corner, middle, edge] = await alphaAt(page, out.bytes, [[0.02, 0.02], [0.5, 0.5], [0.97, 0.5]]);
    assert.equal(corner, 0, 'the corner is clear');
    assert.equal(middle, 255, 'the badge is solid');
    assert.equal(edge, 0);
  },

  async 'over 1024 px it waits for the go; Cancel stops between tiles, Go on finishes'({ open, drop, save, choose, assert, page, sees, shot }) {
    await open(PATH);
    await download(page);
    await choose('Bigger by', '2×');
    await drop('mid.jpg');
    await sees('the model takes up to 1024 px');
    assert.equal(await page.locator('button.save').isDisabled(), true, 'nothing to save yet');
    await shot('too-big-1280', 1280);
    await page.getByRole('button', { name: 'Upscale a copy at 1024 px' }).click();
    // Any tile after the first (one takes a quarter of a second or so: an exact one can slip by).
    await page.getByText(/Tile ([2-9]|[1-3]\d) of 45/).first().waitFor({ timeout: 60_000 });
    await page.getByRole('button', { name: 'Cancel' }).click();
    await sees('Stopped');
    const at = await page.locator('progress').count();
    assert.equal(at, 0, 'no progress after Cancel');
    await page.waitForTimeout(600);
    assert.equal(await page.locator('button.save').isDisabled(), true);
    await page.getByRole('button', { name: 'Go on' }).click();
    const out = await save({ timeout: 180_000 });
    assert.equal(out.name, 'mid-2x.jpg');
    assert.deepEqual(dimensions(out.bytes), { width: 2048, height: 1152 });
  },

  async 'two photos: a tap on a row shows that one; both go on together'({ open, drop, save, assert, page, sees }) {
    await open(PATH);
    await download(page);
    await drop(['models-small.jpg', 'models-alpha.png']);
    await save({ count: 2, timeout: 120_000 });
    const row = (name) => page.getByRole('button', { name: `Show ${name}`, exact: true });
    await row('models-alpha.png').click();
    assert.equal(await row('models-alpha.png').getAttribute('aria-pressed'), 'true');
    assert.equal(await row('models-small.jpg').getAttribute('aria-pressed'), 'false');
    assert.ok((await page.locator('figure.plate figcaption').innerText()).includes('models-alpha.png'));
    assert.equal(await page.locator('.file .acts button').count(), 2, 'only Remove on each row');
    await page.getByRole('navigation', { name: 'Go on with the result' }).getByRole('link', { name: /Shrink a photo/ }).click();
    await page.waitForSelector('main[data-ready]');
    assert.equal(new URL(page.url()).pathname, '/shrink-a-photo');
    await sees('models-small-4x.jpg');
    await sees('models-alpha-4x.png');
  },

  async 'the place goes by default, and stays when the setting says so'({ open, drop, save, assert, page }) {
    await open(PATH);
    await download(page);
    await drop('models-small-gps.jpg');
    const out = await save({ timeout: 90_000 });
    assert.equal(readMeta(out.bytes).gps, undefined);
    assert.equal(readMeta(out.bytes).model, undefined);
    // The setting changed in Settings, on the page: the photo is made again with its place.
    await page.locator('.gear').click();
    await page.getByRole('tab', { name: 'Photos', exact: true }).click();
    await page.locator('ewo-sheet.settings').getByRole('switch', { name: 'Remove location when saving' }).click();
    await page.keyboard.press('Escape');
    const kept = await save({ timeout: 90_000 });
    assert.ok(readMeta(kept.bytes).gps, 'the place kept');
    assert.equal(readMeta(kept.bytes).model, 'Pixel 9');
  },

  async 'Settings lists the download, and Remove takes it off the device'({ open, assert, page, sees }) {
    await open(PATH);
    await download(page);
    await page.locator('.gear').click();
    await page.getByRole('tab', { name: 'Downloads', exact: true }).click();
    const sheet = page.locator('ewo-sheet.settings');
    await sheet.getByText('Upscaling model').waitFor();
    await sheet.getByText('Runtime for the models').waitFor();
    for (const name of ['Upscaling model', 'Runtime for the models']) {
      await sheet.locator('.set', { hasText: name }).getByRole('button', { name: 'Remove', exact: true }).click();
      await sheet.getByText(name).waitFor({ state: 'detached' });
    }
    await sheet.getByText('Nothing yet').waitFor();
    const left = await page.evaluate(async () => (await (await caches.open('fundus-models')).keys()).length);
    assert.equal(left, 0, 'the cache is empty');
    await page.keyboard.press('Escape');
    await page.reload();
    await page.waitForSelector('main[data-ready]');
    await sees('One download first');
  },

  async 'not a photo: says so'({ open, drop, page, sees }) {
    await open(PATH);
    await download(page);
    await drop('notes.txt');
    await sees('isn’t a photo');
  },

  async 'fits a phone'({ open, drop, page, save, fitsPhone, shot }) {
    await open(PATH);
    await shot('download-390', 390);
    await download(page);
    await shot('empty-390', 390);
    await drop(['models-small.jpg', 'models-alpha.png']);
    await save({ count: 2, timeout: 120_000 });
    await shot('two-390', 390);
    await fitsPhone();
  },

  async 'before and after open large, stepping through both photos'({ open, drop, save, assert, page, choose }) {
    await open(PATH);
    await download(page);
    await drop(['models-small.jpg', 'models-alpha.png']);
    await save({ count: 2, timeout: 120_000 });
    await page.getByRole('button', { name: 'Show models-alpha.png', exact: true }).click();
    const after = await enlarged(page);
    assert.match(after.what, /4 of 4/);
    assert.match(after.what, /After · models-alpha\.png/);
    await choose('A detail at full size', 'Before');
    const before = await enlarged(page);
    assert.match(before.what, /3 of 4/);
    assert.equal(before.size[0] * 4, after.size[0]);
  },

  ...phoneTests('a long German file name fits a phone', async (t, language) => {
    await t.open(PATH);
    await t.page.getByRole('button', { name: language === 'de' ? / herunterladen$/ : /^Download / }).click();
    await t.page.locator('input[type=file]').first().waitFor({ state: 'attached', timeout: 60_000 });
    await t.page.locator('input[type=file]').first().setInputFiles([await longNamed(t, 'models-small.jpg', 'jpg', 'image/jpeg')]);
    await t.page.locator('button.save:not([disabled])').waitFor({ timeout: 120_000 });
    await t.fitsPhone();
  }),
};
