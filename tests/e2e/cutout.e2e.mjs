// F-111 Remove background: the model downloads on a tap (only GETs of its own /models/ files), then
// each result checked in its saved pixels: the PNG clear where the background was and solid on the
// subject; on a colour (a JPG from a JPG, white, then black); a sticker cropped with a white edge;
// the brush removing and keeping (mouse and touch) and Undo; two photos one after the other; a photo
// over 4096 px cut out at 4096; the options remembered; ONNX Runtime on threads. A colour of your own
// beside the presets (Own, its picker: a drag, the keys, a hex), the photo and the result large, and
// the colour choices on a phone in English and German.

import { dimensions, sniff } from '../../src/lib/files.ts';
import { filesFor } from '../../shared/models.mjs';
import { axis, dragArea, near, openColourIn, panelOnScreen, valueOf } from './colour-picker.mjs';
import { enlarged, phoneTests } from './preview.mjs';

const PATH = '/remove-background';

/** A fresh context has nothing kept: tap Download and wait for the tool. Returns the requests it made. */
async function download(page) {
  const seen = [];
  // http(s) only: WebKit reports the page's own blob: URLs as requests too.
  const on = (r) => /^https?:/.test(r.url()) && seen.push(`${r.method()} ${new URL(r.url()).pathname}`);
  page.on('request', on);
  await page.getByRole('button', { name: /^Download |herunterladen$/ }).click();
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

/** RGBA at points given as shares of the width and height, and the size, from an image's bytes. */
async function pixels(page, bytes, points) {
  return page.evaluate(
    async ({ b64, points }) => {
      const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const bmp = await createImageBitmap(new Blob([bin]), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      const c = new OffscreenCanvas(bmp.width, bmp.height);
      const g = c.getContext('2d');
      g.drawImage(bmp, 0, 0);
      const d = g.getImageData(0, 0, bmp.width, bmp.height).data;
      const at = ([x, y]) => {
        const i = (Math.round(y * (bmp.height - 1)) * bmp.width + Math.round(x * (bmp.width - 1))) * 4;
        return [d[i], d[i + 1], d[i + 2], d[i + 3]];
      };
      return { width: bmp.width, height: bmp.height, at: points.map(at) };
    },
    { b64: Buffer.from(bytes).toString('base64'), points },
  );
}

/** Along the middle row of a sticker: the first visible pixel from the left, and one well inside. */
async function stickerRow(page, bytes) {
  return page.evaluate(async (b64) => {
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const bmp = await createImageBitmap(new Blob([bin]), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const c = new OffscreenCanvas(bmp.width, bmp.height);
    const g = c.getContext('2d');
    g.drawImage(bmp, 0, 0);
    const y = Math.round(bmp.height * 0.55);
    const d = g.getImageData(0, y, bmp.width, 1).data;
    let first = -1;
    for (let x = 0; x < bmp.width; x++) if (d[x * 4 + 3] > 250) { first = x; break; }
    const px = (x) => [d[x * 4], d[x * 4 + 1], d[x * 4 + 2], d[x * 4 + 3]];
    return { width: bmp.width, height: bmp.height, first, edge: px(first + 3), inside: px(first + 60), left: px(0) };
  }, Buffer.from(bytes).toString('base64'));
}

/** What the tool keeps (its result, colour, own colour, brush), once it has written `want`'s keys. */
async function kept(page, want = {}) {
  await page.waitForFunction(
    (want) => {
      const k = JSON.parse(localStorage.getItem('fundus:tool:cutout') ?? '{}');
      return Object.entries(want).every(([key, v]) => k[key] === v);
    },
    want,
    { timeout: 5000 },
  );
  return page.evaluate(() => JSON.parse(localStorage.getItem('fundus:tool:cutout') ?? '{}'));
}

/** A preset's state in the Colour group: 'true' or 'false'. */
const preset = (page, name) => page.getByRole('radiogroup', { name: 'Colour' }).getByRole('radio', { name, exact: true }).getAttribute('aria-checked');

/** A drag over the editor from one point to another, given as shares of its size. */
async function brush(page, [x1, y1], [x2, y2], { touch = false } = {}) {
  const box = await page.locator('.brush').boundingBox();
  const a = { x: box.x + box.width * x1, y: box.y + box.height * y1 };
  const b = { x: box.x + box.width * x2, y: box.y + box.height * y2 };
  if (!touch) {
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    for (let k = 1; k <= 8; k++) await page.mouse.move(a.x + ((b.x - a.x) * k) / 8, a.y + ((b.y - a.y) * k) / 8);
    await page.mouse.up();
    return;
  }
  // A finger: pointer events as a touch screen sends them.
  const el = page.locator('.brush');
  const ev = (type, p) => el.dispatchEvent(type, { pointerType: 'touch', pointerId: 7, isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: p.x, clientY: p.y, bubbles: true });
  await ev('pointerdown', a);
  for (let k = 1; k <= 8; k++) await ev('pointermove', { x: a.x + ((b.x - a.x) * k) / 8, y: a.y + ((b.y - a.y) * k) / 8 });
  await ev('pointerup', b);
}

export default {
  async 'a colour of your own: Own beside the presets, its picker by drag, keys and hex; the result on it'({ open, drop, save, choose, assert, page, shot }) {
    await open(PATH);
    await download(page);
    await choose('Make', 'On a colour');
    const own = page.getByRole('button', { name: /^Your own colour: #/ });
    assert.equal((await own.innerText()).trim(), 'Own', 'the fourth choice says what it is');
    assert.equal(await own.getAttribute('aria-label'), 'Your own colour: #3B82F6');
    assert.equal(await preset(page, 'White'), 'true');
    assert.doesNotMatch(await own.getAttribute('class'), /\bchosen\b/);
    // Opening it makes your own colour the one in use: the presets let go, Own has the ring.
    const { panel, picker } = await openColourIn(page, 'Your own colour');
    assert.equal(await preset(page, 'White'), 'false');
    assert.match(await own.getAttribute('class'), /\bchosen\b/);
    await kept(page, { colour: '#3b82f6' });
    await shot('own-open-1280', 1280);
    // A drag: 80 % saturation, 70 % brightness.
    await dragArea(page, picker, [0.5, 0.5], [0.8, 0.3]);
    assert.equal(await axis(picker, 's').getAttribute('aria-valuenow'), '80');
    assert.equal(await axis(picker, 'v').getAttribute('aria-valuenow'), '70');
    const dragged = await valueOf(picker);
    await kept(page, { colour: dragged, own: dragged });
    // A key: brightness down by 1 %.
    await axis(picker, 'v').focus();
    await page.keyboard.press('ArrowDown');
    assert.equal(await axis(picker, 'v').getAttribute('aria-valuenow'), '69');
    await kept(page, { colour: await valueOf(picker) });
    // A hex typed in its field.
    const hex = picker.locator('input.field');
    await hex.fill('#1d6b3a');
    await hex.press('Enter');
    await kept(page, { colour: '#1d6b3a', own: '#1d6b3a' });
    await panel.getByRole('button', { name: 'Done' }).click();
    await panel.waitFor({ state: 'hidden' });
    // A preset, then Own again: your colour waited beside them.
    await page.getByRole('radio', { name: 'Black' }).click();
    await kept(page, { colour: '#000000', own: '#1d6b3a' });
    assert.equal(await own.getAttribute('aria-label'), 'Your own colour: #1D6B3A');
    assert.doesNotMatch(await own.getAttribute('class'), /\bchosen\b/);
    await own.click();
    await kept(page, { colour: '#1d6b3a' });
    await page.keyboard.press('Escape');
    await panel.waitFor({ state: 'hidden' });
    assert.equal(new URL(page.url()).pathname, PATH, 'Esc closed the panel, not the tool');
    // The ball on it.
    await drop('models-ball.jpg');
    const out = await save({ timeout: 90_000 });
    const { at } = await pixels(page, out.bytes, [[0.03, 0.03]]);
    near(assert, `#${at[0].slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join('')}`, [0x1d, 0x6b, 0x3a], 6);
    await shot('own-1280', 1280);
  },

  async 'the photo and the result open large: before and after'({ open, drop, save, assert, page, shot }) {
    await open(PATH);
    await download(page);
    await drop('models-mug.png');
    await page.locator('.brush').waitFor({ timeout: 60_000 });
    await save({ timeout: 90_000 });
    // The editor's Enlarge: the result first, the photo one step back.
    const big = await enlarged(page, 0, shot);
    assert.match(big.what, /2 of 2/);
    assert.match(big.what, /After · models-mug\.png/);
    assert.deepEqual(big.size, [1200, 900]);
    await page.locator('main button.enlarge').first().click();
    const box = page.locator('dialog.lightbox');
    await box.locator('img').waitFor();
    await page.keyboard.press('ArrowLeft');
    await box.locator('.what', { hasText: 'Before · models-mug.png' }).waitFor();
    await page.keyboard.press('Escape');
    await box.waitFor({ state: 'hidden' });
    // The small result beside its facts has one too.
    assert.match((await enlarged(page, 1)).what, /After · models-mug\.png/);
  },

  async 'stopped before the model looked: the photo opens large as it came'({ open, drop, assert, page }) {
    await open(PATH);
    await download(page);
    await drop(['models-mug.png', 'models-ball.jpg']);
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await page.locator('.frame.waiting').waitFor();
    const big = await enlarged(page, 0);
    assert.match(big.what, /Before · models-mug\.png/);
    assert.deepEqual(big.size, [1200, 900]);
  },

  ...phoneTests('the colour choices and the picker fit a phone', async ({ open, choose, page, assert, fitsPhone, shot }, language) => {
    const de = language === 'de';
    await open(PATH);
    await page.setViewportSize({ width: 390, height: 844 });
    await download(page);
    await choose(de ? 'Machen' : 'Make', de ? 'Auf einer Farbe' : 'On a colour');
    await fitsPhone();
    await page.setViewportSize({ width: 390, height: 844 });
    const { panel } = await openColourIn(page, de ? 'Deine eigene Farbe' : 'Your own colour');
    await panelOnScreen(page, assert, panel);
    await shot(`own-390-${language}`, 390);
    await page.keyboard.press('Escape');
    await panel.waitFor({ state: 'hidden' });
  }),

  async 'downloads only its own files, then the mug cut out: clear around it, solid on it'({ open, drop, save, assert, page, sees, shot }) {
    await open(PATH);
    await sees('One download first');
    const requests = await download(page);
    const wanted = filesFor('cutout').map((f) => `GET ${f.path}`);
    assert.deepEqual(requests.filter((r) => r.includes('/models/')).sort(), [...wanted].sort(), 'each of its files once');
    assert.deepEqual(requests.filter((r) => !r.startsWith('GET /models/')), [], 'nothing but its own /models/ files');
    await drop('models-mug.png');
    const out = await save({ timeout: 90_000 });
    assert.equal(out.name, 'models-mug-cutout.png');
    assert.equal(sniff(out.bytes), 'png');
    assert.deepEqual(dimensions(out.bytes), { width: 1200, height: 900 });
    const { at } = await pixels(page, out.bytes, [[0.03, 0.03], [0.97, 0.97], [0.12, 0.5], [0.5, 0.92], [0.4, 0.5], [0.52, 0.35], [0.7, 0.45]]);
    for (const [i, p] of at.slice(0, 4).entries()) assert.ok(p[3] <= 2, `background ${i} clear: ${p}`);
    for (const [i, p] of at.slice(4).entries()) assert.ok(p[3] >= 250, `subject ${i} solid: ${p}`);
    assert.ok(at[4][0] > 180 && at[4][1] < 90, `the mug is red where it's solid: ${at[4]}`);
    assert.equal(await page.evaluate(() => crossOriginIsolated), true, 'cross-origin isolated');
    const took = await page.locator('.took').innerText();
    const threads = Number(took.match(/on (\d+) threads?/)?.[1]);
    assert.ok(threads > 1, `ran on ${threads} threads: ${took}`);
    await shot('mug-1280', 1280);
    await shot('mug-390', 390);
  },

  async 'on a colour: the JPG ball on white, then on black'({ open, drop, save, choose, assert, page, shot }) {
    await open(PATH);
    await download(page);
    await choose('Make', 'On a colour');
    await drop('models-ball.jpg');
    const white = await save({ timeout: 90_000 });
    assert.equal(white.name, 'models-ball-cutout.jpg');
    assert.equal(sniff(white.bytes), 'jpeg');
    assert.deepEqual(dimensions(white.bytes), { width: 1000, height: 750 });
    let { at } = await pixels(page, white.bytes, [[0.03, 0.03], [0.5, 0.5]]);
    assert.ok(at[0].slice(0, 3).every((v) => v >= 245), `white around it: ${at[0]}`);
    assert.ok(at[1][2] > at[1][0] + 60, `the ball stays blue: ${at[1]}`);
    await page.getByRole('radio', { name: 'Black' }).click();
    const black = await save({ timeout: 30_000 });
    ({ at } = await pixels(page, black.bytes, [[0.03, 0.03], [0.5, 0.5]]));
    assert.ok(at[0].slice(0, 3).every((v) => v <= 4), `black around it: ${at[0]}`);
    await shot('colour-1280', 1280);
  },

  async 'a sticker: cropped to the mug with a white edge, on transparency'({ open, drop, save, choose, assert, page }) {
    await open(PATH);
    await download(page);
    await choose('Make', 'Sticker');
    await drop('models-mug.png');
    const out = await save({ timeout: 90_000 });
    assert.equal(out.name, 'models-mug-sticker.png');
    assert.equal(sniff(out.bytes), 'png');
    const s = await stickerRow(page, out.bytes);
    // The mug with its handle is about 490 × 450 of the 1200 × 900; with a 15 px edge on each side.
    assert.ok(s.width > 480 && s.width < 600 && s.height > 440 && s.height < 560, `cropped: ${s.width} × ${s.height}`);
    assert.ok(s.first >= 0 && s.first < 12, `the edge starts near the crop: ${s.first}`);
    assert.ok(s.edge.slice(0, 3).every((v) => v >= 240), `white edge: ${s.edge}`);
    assert.ok(s.inside[0] > s.inside[1] + 60 && s.inside[0] > s.inside[2] + 60, `then the red mug: ${s.inside}`);
    assert.equal(s.left[3], 0, 'clear outside the edge');
  },

  async 'the brush removes and keeps, by mouse and by touch; Undo takes a stroke back'({ open, drop, save, choose, assert, page, sees, shot }) {
    await open(PATH);
    await download(page);
    await drop('models-mug.png');
    await page.locator('.brush').waitFor({ timeout: 60_000 });
    const before = await save({ timeout: 90_000 });
    const spot = [[0.45, 0.5], [0.1, 0.1]];
    let { at } = await pixels(page, before.bytes, spot);
    assert.ok(at[0][3] >= 250 && at[1][3] <= 2, 'as the model left it');
    // Remove across the mug's middle with the mouse.
    await choose('Brush', 'Remove');
    await brush(page, [0.4, 0.5], [0.5, 0.5]);
    await sees('1 stroke');
    ({ at } = await pixels(page, (await save({ timeout: 30_000 })).bytes, spot));
    assert.ok(at[0][3] <= 2, `removed: ${at[0]}`);
    // Keep a patch of the background with a finger.
    await choose('Brush', 'Keep');
    await brush(page, [0.08, 0.1], [0.12, 0.1], { touch: true });
    await sees('2 strokes');
    ({ at } = await pixels(page, (await save({ timeout: 30_000 })).bytes, spot));
    assert.ok(at[1][3] >= 250, `kept: ${at[1]}`);
    await shot('brushed-1280', 1280);
    // Undo, with the button and with the keys.
    await page.getByRole('button', { name: 'Undo' }).click();
    await sees('1 stroke');
    await page.keyboard.press('ControlOrMeta+z');
    await sees('No strokes yet');
    ({ at } = await pixels(page, (await save({ timeout: 30_000 })).bytes, spot));
    assert.ok(at[0][3] >= 250 && at[1][3] <= 2, 'back as the model left it');
  },

  async 'two photos one after the other, each fixed on its own'({ open, drop, save, assert, page, sees }) {
    await open(PATH);
    await download(page);
    await drop(['models-mug.png', 'models-ball.jpg']);
    const both = await save({ count: 2, timeout: 120_000 });
    assert.deepEqual(both.map((f) => f.name).sort(), ['models-ball-cutout.png', 'models-mug-cutout.png']);
    for (const f of both) {
      const { at } = await pixels(page, f.bytes, [[0.03, 0.03], [0.5, 0.52]]);
      assert.ok(at[0][3] <= 2 && at[1][3] >= 250, `${f.name}: ${at}`);
    }
    // The second into the editor (a tap on its row); a stroke there leaves the first as it was.
    const row = (name) => page.getByRole('button', { name: `Show ${name}`, exact: true });
    assert.equal(await row('models-mug.png').getAttribute('aria-pressed'), 'true');
    await row('models-ball.jpg').click();
    assert.equal(await row('models-ball.jpg').getAttribute('aria-pressed'), 'true');
    assert.equal(await row('models-mug.png').getAttribute('aria-pressed'), 'false');
    assert.equal(await page.locator('.file .acts button').count(), 2, 'only Remove on each row');
    await page.locator('.brush').waitFor();
    await brush(page, [0.45, 0.5], [0.55, 0.5]);
    const again = await save({ count: 2, timeout: 60_000 });
    const ball = again.find((f) => f.name === 'models-ball-cutout.png');
    const mug = again.find((f) => f.name === 'models-mug-cutout.png');
    assert.ok((await pixels(page, ball.bytes, [[0.5, 0.5]])).at[0][3] <= 2, 'the ball has a hole');
    assert.deepEqual(mug.bytes, both.find((f) => f.name === 'models-mug-cutout.png').bytes, 'the mug is the same');
    // Both go on together.
    await page.getByRole('navigation', { name: 'Go on with the result' }).getByRole('link', { name: /Resize & crop/ }).click();
    await page.waitForSelector('main[data-ready]');
    assert.equal(new URL(page.url()).pathname, '/resize-and-crop');
    await sees('2 photos');
  },

  async 'Cancel stops the model and keeps the photos, with no failure; Go on finishes'({ open, drop, save, assert, page, sees }) {
    await open(PATH);
    await download(page);
    await drop(['models-mug.png', 'models-ball.jpg']);
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await sees('Stopped.');
    assert.equal(await page.getByRole('button', { name: 'Cancel', exact: true }).count(), 0);
    await page.waitForTimeout(2500);
    assert.equal(await page.getByRole('alert').count(), 0, 'no failure said');
    assert.equal(await page.locator('.file').filter({ hasText: 'Stopped.' }).count(), 2, 'both photos stay, stopped');
    assert.equal(await page.locator('button.save').isDisabled(), true, 'nothing to save');
    await page.getByRole('button', { name: 'Go on', exact: true }).click();
    const both = await save({ count: 2, timeout: 120_000 });
    assert.deepEqual(both.map((f) => f.name).sort(), ['models-ball-cutout.png', 'models-mug-cutout.png']);
  },

  async 'over 4096 px: cut out at 4096, and says so'({ open, drop, save, assert, page, sees }) {
    await open(PATH);
    await download(page);
    await drop('models-huge.jpg');
    await sees('Over 4096 px: cut out at 4096 × 2294.');
    const out = await save({ timeout: 120_000 });
    assert.equal(sniff(out.bytes), 'png');
    assert.deepEqual(dimensions(out.bytes), { width: 4096, height: 2294 });
    const { at } = await pixels(page, out.bytes, [[0.03, 0.03], [0.45, 0.5]]);
    assert.ok(at[0][3] <= 2 && at[1][3] >= 250, `${at}`);
  },

  async 'remembers the result, the colour and the brush, not the photos'({ open, choose, page, assert, drop, engine }) {
    await open(PATH);
    await download(page);
    await choose('Make', 'On a colour');
    await page.getByRole('radio', { name: 'Black' }).click();
    await drop('models-ball.jpg');
    await page.locator('.brush').waitFor({ timeout: 60_000 });
    await choose('Brush', 'Keep');
    if (!(await reloaded(page, engine))) {
      const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('fundus:tool:cutout') ?? '{}'));
      assert.deepEqual([kept.result, kept.colour, kept.mode], ['colour', '#000000', 'keep']);
      return;
    }
    const on = (group, option) => page.getByRole('radiogroup', { name: group }).getByRole('radio', { name: option, exact: true }).getAttribute('aria-checked');
    assert.equal(await on('Make', 'On a colour'), 'true');
    assert.equal(await on('Colour', 'Black'), 'true');
    assert.equal(await page.locator('.brush').count(), 0, 'no photo kept');
    await drop('models-ball.jpg');
    await page.locator('.brush').waitFor({ timeout: 60_000 });
    assert.equal(await on('Brush', 'Keep'), 'true');
  },

  async 'not a photo: says so'({ open, drop, page, sees }) {
    await open(PATH);
    await download(page);
    await drop('notes.txt');
    await sees('isn’t a photo');
  },

  async 'fits a phone'({ open, drop, page, save, choose, fitsPhone, shot }) {
    await open(PATH);
    await shot('download-390', 390);
    await download(page);
    await shot('empty-390', 390);
    await drop('models-mug.png');
    await save({ timeout: 90_000 });
    await choose('Make', 'On a colour');
    await save({ timeout: 30_000 });
    await shot('colour-390', 390);
    await fitsPhone();
  },
};
