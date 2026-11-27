// F-403 Colours: the picker and the field following each other (a drag, a finger, the keys, a hex
// or a name typed), a typed colour in every code, a pick from a photo (tap and arrow keys) and the
// photo large, the contrast against white, black or a typed colour, a colour from the home, nothing
// kept, a phone in English and German.

import { axis, dragArea, near, touchArea, valueOf } from './colour-picker.mjs';
import { enlarged, phoneTests } from './preview.mjs';

const picker = (page) => page.locator('main ewo-colour-picker');
const field = (page) => page.getByLabel('Colour', { exact: true });

const line = (page, label) => page.locator(`.line:has(.lab:text-is("${label}")) .val`);

export default {
  async 'the picker first: a drag, a finger, the keys and a typed colour, the field following'({ open, fill, assert, page, shot }) {
    await open('/colours');
    const el = picker(page);
    assert.equal(await valueOf(el), '#ffe14a', 'the picker shows the colour the tool opens with');
    // A drag to the middle: half saturation, half brightness, the yellow's hue.
    await dragArea(page, el, [0.9, 0.1], [0.5, 0.5]);
    assert.equal(await axis(el, 's').getAttribute('aria-valuenow'), '50');
    assert.equal(await axis(el, 'v').getAttribute('aria-valuenow'), '50');
    const dragged = await field(page).inputValue();
    near(assert, dragged, [128, 117, 64]);
    assert.equal(await line(page, 'HEX').innerText(), dragged);
    assert.equal(await valueOf(el), dragged);
    // A finger down the area takes the page's scroll from it (touch-action: none) and picks.
    await touchArea(el, [0.5, 0.5], [0.2, 0.8]);
    assert.equal(await axis(el, 's').getAttribute('aria-valuenow'), '20');
    assert.equal(await axis(el, 'v').getAttribute('aria-valuenow'), '20');
    // The keys: across is saturation, 1 %; Shift and up is brightness, 10 %, and the focus goes there.
    await axis(el, 's').focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await axis(el, 's').getAttribute('aria-valuenow'), '21');
    await page.keyboard.press('Shift+ArrowUp');
    assert.equal(await axis(el, 'v').getAttribute('aria-valuenow'), '30');
    assert.equal(await el.evaluate((p) => p.shadowRoot.activeElement?.dataset.axis), 'v');
    const keyed = await field(page).inputValue();
    assert.notEqual(keyed, dragged);
    assert.equal(await line(page, 'HEX').innerText(), keyed);
    // The hue strip by its keys.
    await el.locator('.hue .ring').focus();
    await page.keyboard.press('End');
    assert.equal(await el.locator('.hue .ring').getAttribute('aria-valuenow'), '360');
    // A hex typed moves the picker, and so does a name.
    await fill('Colour', '#1d6b3a');
    assert.equal(await valueOf(el), '#1d6b3a');
    assert.match(await axis(el, 's').getAttribute('aria-valuetext'), /, #1D6B3A$/);
    await fill('Colour', 'rebeccapurple');
    assert.equal(await valueOf(el), '#663399');
    // A see-through colour stays see-through when the picker moves it.
    await fill('Colour', 'rgba(255, 0, 0, 0.5)');
    await axis(el, 's').focus();
    await page.keyboard.press('ArrowLeft');
    assert.match(await field(page).inputValue(), /^#ff0[0-9a-f]0[0-9a-f]80$/);
    await shot('picker', 1280);
    await shot('picker-phone', 390);
  },

  async 'a typed colour in every code'({ open, fill, assert, page, sees, shot }) {
    await open('/colours');
    await fill('Colour', 'oklch(0.909262 0.164713 97.6115)');
    assert.equal(await line(page, 'HEX').innerText(), '#ffe14a');
    assert.equal(await line(page, 'RGB').innerText(), 'rgb(255, 225, 74)');
    assert.equal(await line(page, 'HSL').innerText(), 'hsl(50.1, 100%, 64.5%)');
    assert.equal(await line(page, 'OKLCH').innerText(), 'oklch(90.9% 0.165 97.6)');
    await fill('Colour', 'rebeccapurple');
    assert.equal(await line(page, 'HEX').innerText(), '#663399');
    await sees('Named rebeccapurple in CSS');
    await fill('Colour', 'hsl(120deg 100% 25% / 50%)');
    assert.equal(await line(page, 'HEX').innerText(), '#00800080');
    assert.equal(await line(page, 'RGB').innerText(), 'rgba(0, 128, 0, 0.5)');
    await fill('Colour', '#F00');
    assert.equal(await line(page, 'OKLCH').innerText(), 'oklch(62.8% 0.258 29.2)');
    await shot('typed', 1280);
    await shot('typed-phone', 390);
  },

  async 'a colour outside sRGB is brought in and says so'({ open, fill, assert, page, sees }) {
    await open('/colours');
    await fill('Colour', 'oklch(0.7 0.4 150)');
    await sees('Outside what most screens show');
    assert.match(await line(page, 'HEX').innerText(), /^#[0-9a-f]{6}$/);
    assert.match(await line(page, 'OKLCH').innerText(), /^oklch\(70(\.\d)?% 0\.1\d\d 15\d(\.\d)?\)$/);
  },

  async 'what it can’t read it says, and keeps the last colour'({ open, fill, assert, page, sees }) {
    await open('/colours');
    await fill('Colour', '#123456');
    await fill('Colour', 'not a colour');
    await sees('isn’t a colour this tool can read');
    assert.equal(await line(page, 'HEX').innerText(), '#123456');
  },

  async 'Copy puts the code on the clipboard'({ open, fill, page, assert, clipboard, engine }) {
    await open('/colours');
    await fill('Colour', 'gold');
    await page.locator('.line:has(.lab:text-is("RGB")) button').click();
    if (engine === 'chromium') assert.equal(await clipboard(), 'rgb(255, 215, 0)');
  },

  async 'contrast: white or black by itself, a typed one, and the levels'({ open, fill, assert, page, sees, text }) {
    await open('/colours');
    await fill('Colour', '#777');
    // #777 stands out more against black (4.69) than white (4.48): black comes first.
    await sees('Black stands out more');
    assert.equal(await text('.ratio'), '4.69:1');
    await fill('Against', 'white');
    assert.equal(await text('.ratio'), '4.48:1');
    await sees('Passes AA for large text');
    const cells = await page.locator('.grades td span').allInnerTexts();
    assert.deepEqual(cells, ['Fail', 'Pass', 'Fail', 'Fail']);
    await fill('Colour', 'black');
    assert.equal(await text('.ratio'), '21.00:1');
    assert.deepEqual(await page.locator('.grades td span').allInnerTexts(), ['Pass', 'Pass', 'Pass', 'Pass']);
    await sees('Passes AAA');
    // The sample shows one on the other, in their own colours.
    const sample = await page.locator('.sample').first().evaluate((el) => [getComputedStyle(el).color, getComputedStyle(el).backgroundColor]);
    assert.deepEqual(sample, ['rgb(0, 0, 0)', 'rgb(255, 255, 255)']);
    await page.getByRole('button', { name: 'Swap' }).click();
    assert.equal(await line(page, 'HEX').innerText(), '#ffffff');
    assert.equal(await page.getByLabel('Against', { exact: true }).inputValue(), '#000000');
  },

  async 'a pick from a photo: a click, then the arrow keys'({ open, drop, assert, page, sees, shot }) {
    await open('/colours');
    await drop('photo.png');
    const canvas = page.locator('.pick canvas');
    await canvas.waitFor();
    await page.waitForFunction(() => document.querySelector('.pick canvas')?.width > 0);
    const box = await canvas.boundingBox();
    await canvas.click({ position: { x: box.width * 0.3, y: box.height * 0.6 } });
    await page.locator('.marker').waitFor();
    const picked = await line(page, 'HEX').innerText();
    // The colour is the average of a small square under the marker: check it against the canvas.
    const expected = await page.evaluate(({ fx, fy }) => {
      const c = document.querySelector('.pick canvas');
      const x = Math.round(c.width * fx);
      const y = Math.round(c.height * fy);
      const r = Math.max(1, Math.round(Math.min(c.width, c.height) / 250));
      const d = c.getContext('2d').getImageData(x - r, y - r, 2 * r + 1, 2 * r + 1).data;
      const sum = [0, 0, 0];
      for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += d[i + k];
      return sum.map((s) => Math.round(s / (d.length / 4)));
    }, { fx: 0.3, fy: 0.6 });
    const got = [1, 3, 5].map((i) => parseInt(picked.slice(i, i + 2), 16));
    for (let k = 0; k < 3; k++) assert.ok(Math.abs(got[k] - expected[k]) <= 3, `${picked} against rgb(${expected})`);
    assert.equal(await page.getByLabel('Colour', { exact: true }).inputValue(), picked);
    // The arrow keys move the marker (and pick again).
    const before = await page.locator('.marker').evaluate((el) => el.style.left);
    await page.locator('.pick').focus();
    await page.keyboard.press('Shift+ArrowRight');
    const after = await page.locator('.marker').evaluate((el) => el.style.left);
    assert.ok(parseFloat(after) > parseFloat(before) + 5, `${before} → ${after}`);
    await sees('900 × 506');
    await shot('photo', 1280);
    await shot('photo-phone', 390);
  },

  async 'the photo opens large, without picking'({ open, drop, assert, page }) {
    await open('/colours');
    await drop('photo.png');
    await page.waitForFunction(() => document.querySelector('.pick canvas')?.width > 0);
    const before = await field(page).inputValue();
    const big = await enlarged(page);
    assert.match(big.what, /photo\.png/);
    assert.deepEqual(big.size, [900, 506]);
    assert.equal(await page.locator('.marker').count(), 0, 'the tap on Enlarge picked nothing');
    assert.equal(await field(page).inputValue(), before);
  },

  async 'a HEIC opens too'({ open, drop, page }) {
    await open('/colours');
    await drop('photo.heic');
    await page.waitForFunction(() => document.querySelector('.pick canvas')?.width > 0, null, { timeout: 60_000 });
  },

  async 'not a photo: says so'({ open, drop, sees }) {
    await open('/colours');
    await drop('notes.txt');
    await sees('isn’t a photo this browser can open');
  },

  async 'a colour pasted on the home opens here with it'({ open, page, assert }) {
    await open('/');
    await page.evaluate(() => {
      const data = new DataTransfer();
      data.setData('text/plain', 'rgb(18, 52, 86)');
      document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true }));
    });
    await page.getByRole('link', { name: /Colours/ }).first().click();
    await page.waitForSelector('main[data-ready]');
    assert.equal(await line(page, 'HEX').innerText(), '#123456');
  },

  async 'a photo dropped on the home opens here, ready to pick from'({ open, drop, page, sees }) {
    await open('/');
    await drop('photo.png');
    await page.getByRole('link', { name: /Colours/ }).first().click();
    await page.waitForSelector('main[data-ready]');
    await page.waitForFunction(() => document.querySelector('.pick canvas')?.width > 0);
    await sees('photo.png');
  },

  async 'nothing is kept'({ open, fill, page, assert }) {
    await open('/colours');
    await fill('Colour', '#abcdef');
    await page.reload();
    await page.waitForSelector('main[data-ready]');
    assert.notEqual(await page.getByLabel('Colour', { exact: true }).inputValue(), '#abcdef');
    const stored = await page.evaluate(() => JSON.stringify(localStorage));
    assert.ok(!stored.includes('abcdef'), 'the colour is never stored');
  },

  async 'in German, with the decimal comma'({ open, fill, page, assert, sees, text }) {
    await open('/colours');
    await page.evaluate(() => localStorage.setItem('fundus:prefs', JSON.stringify({ language: 'de' })));
    await page.reload();
    await page.waitForSelector('main[data-ready]');
    await sees('Kontrast');
    await sees('Aus einem Foto');
    await fill('Farbe', '#777');
    assert.equal(await text('.ratio'), '4,69:1');
    assert.deepEqual(await page.locator('.grades small').allInnerTexts(), ['4,5:1', '3:1', '7:1', '4,5:1']);
    await sees('Groß: ab 24 px, oder 18,7 px fett');
    // The codes stay CSS: a point, whatever the setting.
    assert.equal(await line(page, 'HSL').innerText(), 'hsl(0, 0%, 46.7%)');
  },

  ...phoneTests('the picker, the levels and the photo fit a phone', async ({ open, drop, fill, page, assert, fitsPhone }, language) => {
    await open('/colours');
    await page.setViewportSize({ width: 390, height: 844 });
    const box = await picker(page).boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= 390, `the picker spans ${Math.round(box.x)} to ${Math.round(box.x + box.width)}`);
    // #777: every level fails or passes by little, so each cell has its longest word ("Durchgefallen").
    await fill(language === 'de' ? 'Farbe' : 'Colour', '#777');
    await fitsPhone();
    await drop('photo.jpg');
    await page.waitForFunction(() => document.querySelector('.pick canvas')?.width > 0);
    await fitsPhone();
  }),

  async 'fits a phone'({ open, drop, fill, page, assert, fitsPhone }) {
    await open('/colours');
    await fill('Colour', 'oklch(0.909262 0.164713 97.6115 / 0.333)');
    await page.setViewportSize({ width: 390, height: 844 });
    // The longest code wraps inside its line rather than pushing the page sideways.
    const box = await line(page, 'OKLCH').boundingBox();
    assert.ok(box.x + box.width <= 390, `the OKLCH code ends at ${Math.round(box.x + box.width)} px`);
    await fill('Colour', 'rgba(255, 225, 74, 0.333)');
    await drop('photo.jpg');
    await page.waitForFunction(() => document.querySelector('.pick canvas')?.width > 0);
    await fitsPhone();
  },
};
