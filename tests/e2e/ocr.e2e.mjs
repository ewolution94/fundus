// F-112 Text from a photo: Tesseract's files download on a tap (only GETs of its own /models/ files),
// then a German banking screenshot is read word for word (umlauts, the IBAN, the price), with its
// lines boxed; Copy, Save as .txt and the text going on into Clean up text; English only, kept; two
// photos make one text with their names between; a photo on its side reads after a quarter turn.

import { filesFor } from '../../shared/models.mjs';

const PATH = '/text-from-a-photo';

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

/** The text, once it's there. */
async function readText(page, timeout = 90_000) {
  await page.locator('pre.out').waitFor({ timeout });
  return page.locator('pre.out').innerText();
}

const GERMAN = ['Empfänger: Bäckerei Müller GmbH', 'IBAN: DE89 3704 0044 0532 0130 00', 'Betrag: 1.234,56 €', 'Verwendungszweck: Brötchen für das Büro', 'Ausgeführt am 26.11.2026 in Köln'];

export default {
  async 'downloads only its own files, then reads the German screenshot exactly'({ open, drop, save, assert, page, sees, shot, engine, clipboard }) {
    await open(PATH);
    await sees('One download first');
    const requests = await download(page);
    const wanted = filesFor('ocr').map((f) => `GET ${f.path}`);
    assert.deepEqual(requests.filter((r) => r.includes('/models/')).sort(), [...wanted].sort(), 'each of its files once');
    assert.deepEqual(requests.filter((r) => !r.startsWith('GET /models/')), [], 'nothing but its own /models/ files');
    // Reading: Tesseract's worker asks only for its own files again (its cache is off; ours has them).
    const later = [];
    page.on('request', (r) => later.push(`${r.method()} ${new URL(r.url()).pathname}`));
    await drop('models-text.png');
    const text = await readText(page);
    for (const line of GERMAN) assert.ok(text.includes(line), `reads "${line}" in:\n${text}`);
    assert.ok(/Überweisung bestätigt/.test(text), `the white title on the dark bar too:\n${text}`);
    assert.ok(later.filter((r) => r.includes('/models/')).every((r) => wanted.includes(r)), later.join('\n'));
    // The lines boxed on the picture.
    assert.ok((await page.locator('.seen rect.line').count()) >= 6, 'six lines boxed');
    // The marks agree with the count.
    const unsure = await page.locator('pre.out .unsure').count();
    if (unsure) await sees(`(${unsure} of `);
    else await sees('Every word read with confidence');
    const out = await save();
    assert.equal(out.name, 'models-text-text.txt');
    assert.equal(new TextDecoder().decode(out.bytes), text.replace(/\n$/, ''));
    if (engine === 'chromium') {
      await page.getByRole('button', { name: 'Copy the text' }).click();
      assert.equal(await clipboard(), text.replace(/\n$/, ''));
    }
    await shot('read-1280', 1280);
    await shot('read-390', 390);
  },

  async 'English only reads it again, and is kept'({ open, drop, choose, assert, page, engine }) {
    await open(PATH);
    await download(page);
    await choose('Languages', 'English');
    await drop('models-note.png');
    const text = await readText(page);
    for (const line of ['Meeting notes', 'Thursday at 3 pm in room 4.12', 'Bring the printed invoices']) assert.ok(text.includes(line), `reads "${line}" in:\n${text}`);
    await page.getByText('Read at 3× its size').waitFor();
    if (!(await reloaded(page, engine))) {
      assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('fundus:tool:ocr') ?? '{}').lang), 'eng');
      return;
    }
    assert.equal(await page.getByRole('radiogroup', { name: 'Languages' }).getByRole('radio', { name: 'English' }).getAttribute('aria-checked'), 'true');
  },

  async 'a dark-mode screenshot reads as well: light text on dark'({ open, drop, choose, assert, page }) {
    await open(PATH);
    await download(page);
    await choose('Languages', 'English');
    await drop('models-dark.png');
    const text = await readText(page);
    for (const line of ['Order confirmed', 'Parcel 4417 leaves the depot today', 'Delivery between 9 and 12', 'Track it with the code ZX-209', 'Thank you for shopping with us']) {
      assert.ok(text.includes(line), `reads "${line}" in:\n${text}`);
    }
  },

  async 'two photos make one text, each after its name'({ open, drop, assert, page, save }) {
    await open(PATH);
    await download(page);
    await drop(['models-text.png', 'models-note.png']);
    await page.waitForFunction(() => document.querySelector('pre.out')?.textContent?.includes('models-note.png'), null, { timeout: 120_000 });
    const text = await readText(page);
    const a = text.indexOf('--- models-text.png ---');
    const b = text.indexOf('--- models-note.png ---');
    assert.ok(a === 0 && b > a, `names in order:\n${text}`);
    assert.ok(text.indexOf('Bäckerei Müller') > a && text.indexOf('Bäckerei Müller') < b);
    assert.ok(text.indexOf('Meeting notes') > b);
    const out = await save();
    assert.ok(new TextDecoder().decode(out.bytes).includes('--- models-note.png ---'));
    // A tap on a row shows that photo's lines.
    const row = (name) => page.getByRole('button', { name: `Show ${name}`, exact: true });
    assert.equal(await row('models-text.png').getAttribute('aria-pressed'), 'true');
    await row('models-note.png').click();
    assert.equal(await row('models-note.png').getAttribute('aria-pressed'), 'true');
    assert.equal(await row('models-text.png').getAttribute('aria-pressed'), 'false');
  },

  async 'Cancel stops the reading and keeps the photo, with no failure; Go on reads it'({ open, drop, assert, page, sees }) {
    await open(PATH);
    await download(page);
    await drop('models-text.png');
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await sees('Stopped.');
    await page.waitForTimeout(1500);
    assert.equal(await page.getByRole('alert').count(), 0, 'no failure said');
    assert.equal(await page.locator('pre.out').count(), 0, 'nothing read after Cancel');
    assert.equal(await page.locator('progress').count(), 0, 'no busy line left');
    assert.equal(await page.getByRole('button', { name: 'Remove: models-text.png' }).count(), 1, 'the photo stays');
    await page.getByRole('button', { name: 'Go on', exact: true }).click();
    const text = await readText(page);
    assert.ok(text.includes('Bäckerei Müller'), text);
  },

  async 'after Cancel, a new photo starts the reading again by itself'({ open, drop, page, sees }) {
    await open(PATH);
    await download(page);
    await drop('models-text.png');
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await sees('Stopped.');
    await drop('models-note.png');
    await page.getByRole('button', { name: 'Go on', exact: true }).waitFor({ state: 'detached' });
    await page.locator('pre.out').first().waitFor();
  },

  async 'a photo on its side reads after a quarter turn'({ open, drop, assert, page }) {
    await open(PATH);
    await download(page);
    await drop('models-side.png');
    const before = await page.locator('pre.out').waitFor({ timeout: 90_000 }).then(() => page.locator('pre.out').innerText(), () => '');
    assert.ok(!before.includes('Bäckerei Müller'), 'lying down, it reads nothing useful');
    await page.getByRole('button', { name: 'Turn a quarter: models-side.png' }).click();
    await page.waitForFunction(() => document.querySelector('pre.out')?.textContent?.includes('Bäckerei Müller'), null, { timeout: 90_000 });
    const text = await readText(page);
    for (const line of GERMAN) assert.ok(text.includes(line), `reads "${line}" in:\n${text}`);
  },

  async 'the text goes on into Clean up text'({ open, drop, page, assert }) {
    await open(PATH);
    await download(page);
    await drop('models-note.png');
    await readText(page);
    await page.getByRole('navigation', { name: 'Go on with the result' }).getByRole('link', { name: /Clean up text/ }).click();
    await page.waitForSelector('main[data-ready]');
    assert.equal(new URL(page.url()).pathname, '/clean-up-text');
    const value = await page.locator('textarea').first().inputValue();
    assert.ok(value.includes('Meeting notes'), value);
  },

  async 'not a photo: says so'({ open, drop, page, sees }) {
    await open(PATH);
    await download(page);
    await drop('notes.txt');
    await sees('isn’t a photo');
  },

  async 'fits a phone'({ open, drop, page, fitsPhone, shot }) {
    await open(PATH);
    await shot('download-390', 390);
    await download(page);
    await shot('empty-390', 390);
    await drop(['models-text.png', 'models-note.png']);
    await page.waitForFunction(() => document.querySelector('pre.out')?.textContent?.includes('models-note.png'), null, { timeout: 120_000 });
    await shot('two-390', 390);
    await fitsPhone();
  },
};
