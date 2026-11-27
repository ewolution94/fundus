// F-916 Colour scale: a colour typed becomes eleven steps with its own on the nearest one or pinned,
// each with its codes and its contrast on white and black (AA marked); the four ways out, Copy and
// Save with the bytes checked; a colour pasted on the home; kept choices, not the colour; German.
// The picker beside the field (ColourIn): a drag, the keys, a hex typed in it, Esc, Done and a tap
// outside; on a phone in English and German.

import { axis, dragArea, near, openColourIn, panelOnScreen, valueOf } from './colour-picker.mjs';
import { phoneTests } from './preview.mjs';

const out = (page) => page.locator('.out pre').evaluate((el) => el.textContent);
const row = (page, step) => page.locator('ol.ramp li').filter({ has: page.locator('.sw', { hasText: new RegExp(`^${step}$`) }) });
const hexOf = async (page, step) => (await row(page, step).locator('.hex code').innerText()).trim();

const field = (page) => page.getByLabel('Colour', { exact: true });
const own = (page) => page.locator('ol.ramp li.own .hex code').innerText();

export default {
  async 'the picker beside the field: a drag, the keys, a hex typed in it; the field and the scale follow'({ open, fill, assert, page, shot }) {
    await open('/colour-scale');
    const { button, panel, picker } = await openColourIn(page, 'Pick the colour');
    assert.equal(await button.getAttribute('aria-expanded'), 'true');
    assert.equal(await valueOf(picker), '#3b82f6', 'the example blue, while the field is empty');
    await shot('picker-1280', 1280);
    // To the top right corner: the blue's hue at full saturation and brightness.
    await dragArea(page, picker, [0.3, 0.3], [1.1, -0.1]);
    assert.equal(await axis(picker, 's').getAttribute('aria-valuenow'), '100');
    assert.equal(await axis(picker, 'v').getAttribute('aria-valuenow'), '100');
    const dragged = await field(page).inputValue();
    near(assert, dragged, [0, 97, 255]);
    assert.equal(await own(page), dragged, 'the scale starts from it');
    assert.equal(await button.getAttribute('aria-label'), `Pick the colour: ${dragged.toUpperCase()}`);
    // The keys: Shift and left takes 10 % of the saturation; the strip turns the hue.
    await axis(picker, 's').focus();
    await page.keyboard.press('Shift+ArrowLeft');
    assert.equal(await axis(picker, 's').getAttribute('aria-valuenow'), '90');
    await picker.locator('.hue .ring').focus();
    await page.keyboard.press('Shift+ArrowLeft');
    const keyed = await field(page).inputValue();
    assert.notEqual(keyed, dragged);
    assert.equal(await own(page), keyed);
    // A hex typed (or pasted) in the panel's own field.
    const hex = picker.locator('input.field');
    await hex.fill('#16a34a');
    await hex.press('Enter');
    assert.equal(await field(page).inputValue(), '#16a34a');
    assert.equal(await own(page), '#16a34a');
    // Typing there keeps the shell's keys out: / doesn't open search, Esc closes only the panel.
    await hex.press('/');
    assert.equal(await page.locator('header.searching').count(), 0, '/ in the hex field is just a /');
    await hex.press('Escape');
    await panel.waitFor({ state: 'hidden' });
    assert.equal(new URL(page.url()).pathname, '/colour-scale', 'Esc closed the panel, not the tool');
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('aria-expanded')), 'false', 'the focus is back on the button');
    // Done closes it, and so does a tap outside.
    await button.click();
    await panel.getByRole('button', { name: 'Done' }).click();
    await panel.waitFor({ state: 'hidden' });
    await button.click();
    await page.locator('main h1').click();
    await panel.waitFor({ state: 'hidden' });
    // The other way round: a colour typed in the field moves the picker.
    await fill('Colour', 'teal');
    await button.click();
    assert.equal(await valueOf(picker), '#008080');
    await page.keyboard.press('Escape');
  },

  ...phoneTests('the picker fits a phone, under its button', async ({ open, page, assert, fitsPhone, shot }, language) => {
    await open('/colour-scale');
    await page.setViewportSize({ width: 390, height: 844 });
    const { button, panel, picker } = await openColourIn(page, language === 'de' ? 'Farbe wählen' : 'Pick the colour');
    await panelOnScreen(page, assert, panel);
    await shot(`picker-390-${language}`, 390);
    const under = await button.boundingBox();
    assert.ok((await panel.boundingBox()).y >= under.y + under.height, 'below its button');
    // A finger's drag works on the phone's panel too.
    await dragArea(page, picker, [0.5, 0.5], [0.25, 0.75]);
    assert.equal(await axis(picker, 's').getAttribute('aria-valuenow'), '25');
    await panel.getByRole('button', { name: language === 'de' ? 'Fertig' : 'Done' }).click();
    await fitsPhone();
  }),

  async 'a colour typed: eleven steps, its own on the nearest, contrast and AA per step'({ open, fill, assert, page, sees }) {
    await open('/colour-scale');
    await fill('Colour', '#3b82f6');
    assert.equal(await page.locator('ol.ramp li').count(), 11);
    await sees('It lands on 500, the step nearest its lightness.');
    assert.equal(await hexOf(page, 500), '#3b82f6');
    assert.equal(await page.locator('ol.ramp li.own .sw').innerText(), '500');
    // 500 on white is 3.68 (fails AA); 600 passes.
    const own = row(page, 500).locator('.on.white');
    assert.match(await own.innerText(), /3\.68/);
    assert.equal(await own.locator('.aa').count(), 0);
    assert.equal(await row(page, 600).locator('.on.white .aa').count(), 1);
    assert.equal(await row(page, 50).locator('.on.black .aa').count(), 1);
    // Every step a hex, falling in lightness.
    const hexes = await page.locator('ol.ramp .hex code').allInnerTexts();
    assert.equal(hexes.length, 11);
    for (const h of hexes) assert.match(h, /^#[0-9a-f]{6}$/);
    const css = await out(page);
    assert.ok(css.startsWith(':root {\n  --brand-50: #'));
    assert.ok(css.includes('  --brand-500: #3b82f6;'));
    assert.ok(css.includes('@supports (color: oklch(0% 0 0))'));
  },

  async 'pinned to a step, and the hue turned'({ open, fill, choose, check, assert, page, sees }) {
    await open('/colour-scale');
    await fill('Colour', 'rgb(59 130 246)');
    const before = await hexOf(page, 950);
    await choose('Your colour', 'Pinned');
    await page.getByLabel('Pin it to', { exact: true }).selectOption('200');
    await sees('It sits on 200; the other steps stretch around it.');
    assert.equal(await hexOf(page, 200), '#3b82f6');
    assert.equal(await page.locator('ol.ramp li.own .sw').innerText(), '200');
    assert.notEqual(await hexOf(page, 950), before);
    const plain = await hexOf(page, 50);
    await check('Turn the hue slightly', true);
    assert.notEqual(await hexOf(page, 50), plain, 'the lights turn');
    assert.equal(await hexOf(page, 200), '#3b82f6', 'the colour stays');
  },

  async 'a name, the four ways out, Copy and Save with the bytes'({ open, fill, choose, save, assert, page, clipboard, engine }) {
    await open('/colour-scale');
    await fill('Colour', 'oklch(70% 0.3 150)');
    await page.getByText('Outside sRGB').first().waitFor();
    await fill('Name', 'Ocean Blue');
    await page.getByText('--ocean-blue-500').first().waitFor();
    let css = await out(page);
    assert.ok(css.includes('--ocean-blue-950:'));
    assert.ok(css.includes('@media (color-gamut: p3)'), 'a vivid green gets wider P3 colours');
    let saved = await save();
    assert.equal(saved.name, 'ocean-blue.css');
    assert.equal(new TextDecoder().decode(saved.bytes), css);

    await choose('Out', 'Tailwind v4');
    css = await out(page);
    assert.match(css, /^@theme \{\n {2}--color-ocean-blue-50: oklch\(/);
    saved = await save();
    assert.equal(saved.name, 'ocean-blue.theme.css');

    await choose('Out', 'Tailwind v3');
    assert.ok((await out(page)).includes("'ocean-blue': {"));
    assert.equal((await save()).name, 'tailwind.config.js');

    await choose('Out', 'JSON tokens');
    saved = await save();
    assert.equal(saved.name, 'ocean-blue.tokens.json');
    const tokens = JSON.parse(new TextDecoder().decode(saved.bytes));
    assert.deepEqual(Object.keys(tokens['ocean-blue']), ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950']);
    assert.equal(tokens['ocean-blue']['400'].$value.hex, await hexOf(page, 400));

    await page.locator('.out-s').getByRole('button', { name: 'Copy' }).click();
    if (engine === 'chromium') assert.equal(await clipboard(), await out(page));
    await row(page, 700).getByRole('button', { name: 'Copy' }).click();
    if (engine === 'chromium') assert.equal(await clipboard(), await hexOf(page, 700));
  },

  async 'not a colour: says so plainly'({ open, fill, sees, assert, page }) {
    await open('/colour-scale');
    await fill('Colour', 'blurple');
    await sees('That isn’t a colour this tool can read.');
    assert.equal(await page.locator('ol.ramp li').count(), 11, 'the last scale stays');
  },

  async 'the choices are kept, the colour and its name are not'({ open, fill, choose, check, assert, page }) {
    await open('/colour-scale');
    await fill('Colour', '#ef4444');
    await fill('Name', 'secret');
    await choose('Your colour', 'Pinned');
    await page.getByLabel('Pin it to', { exact: true }).selectOption('600');
    await check('Turn the hue slightly', true);
    await choose('Out', 'Tailwind v3');
    await page.waitForTimeout(100);
    await page.reload();
    await page.waitForSelector('main[data-ready]');
    assert.equal(await page.getByRole('radio', { name: 'Pinned' }).getAttribute('aria-checked'), 'true');
    assert.equal(await page.getByLabel('Pin it to', { exact: true }).inputValue(), '600');
    assert.equal(await page.getByRole('switch', { name: /Turn the hue/ }).getAttribute('aria-checked'), 'true');
    assert.equal(await page.getByRole('radio', { name: 'Tailwind v3' }).getAttribute('aria-checked'), 'true');
    assert.equal(await page.getByLabel('Colour', { exact: true }).inputValue(), '');
    const stored = await page.evaluate(() => JSON.stringify(localStorage));
    assert.ok(!stored.includes('ef4444') && !stored.includes('secret'));
  },

  async 'a colour pasted on the home opens here with it'({ open, page, assert }) {
    await open('/');
    await page.evaluate(() => localStorage.setItem('fundus:shared', JSON.stringify({ dev: true })));
    await page.reload();
    await page.evaluate(() => {
      const data = new DataTransfer();
      data.setData('text/plain', '#16a34a');
      document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true }));
    });
    await page.getByRole('link', { name: /Colour scale/ }).first().click();
    await page.waitForSelector('main[data-ready]');
    assert.equal(await page.getByLabel('Colour', { exact: true }).inputValue(), '#16a34a');
    assert.equal(await page.locator('ol.ramp li.own .hex code').innerText(), '#16a34a');
  },

  async 'in German'({ open, fill, page, sees }) {
    await open('/colour-scale');
    await page.evaluate(() => localStorage.setItem('fundus:prefs', JSON.stringify({ language: 'de' })));
    await page.reload();
    await page.waitForSelector('main[data-ready]');
    await fill('Farbe', '#3b82f6');
    await sees('Sie landet auf 500');
    await sees('Auf Weiß');
    await fill('Farbe', 'blau-ish');
    await sees('Das ist keine Farbe');
  },

  async 'looks'({ open, fill, page, shot, choose }) {
    await open('/colour-scale');
    await fill('Colour', '#3b82f6');
    await shot('blue-390', 390);
    await shot('blue-1280', 1280);
    await fill('Colour', '#ffe14a');
    await choose('Out', 'Tailwind v4');
    await shot('yellow-390', 390);
    await page.getByRole('radio', { name: 'CSS' }).waitFor();
  },

  async 'fits a phone'({ open, fill, fitsPhone }) {
    await open('/colour-scale');
    await fill('Colour', 'oklch(70% 0.3 150)');
    await fill('Name', 'a-very-long-name-for-a-colour-scale-that-goes-on');
    await fitsPhone();
  },
};
