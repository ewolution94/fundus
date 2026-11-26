// F-802 Ruler. The guess (CSS's 96 px to the inch) flagged until it's set; the ticks and the markers
// placed by it; a marker dragged and stepped with the keys; calibrating with the card outline (dragged,
// nudged, Done kept for this screen across a reload, Cancel, Back to the guess); inches through the
// shared Units setting; on a phone the ruler runs down the long side; German; a phone.

const GUESS = 96 / 25.4;
/** The scale's zero sits this far into the strip. */
const PAD = 16;

/** Metric to start with (en-US would put inches first), as long as nobody changes it. */
const metric = (page) =>
  page.addInitScript(() => {
    if (!localStorage.getItem('fundus:shared')) localStorage.setItem('fundus:shared', JSON.stringify({ units: 'metric' }));
  });

const marker = (page, which) => page.getByRole('slider', { name: which === 'a' ? 'First marker' : 'Second marker' });
const mmOf = async (page, which) => Number(await marker(page, which).getAttribute('data-mm'));
const distance = async (page) => Number(await page.locator('[data-distance]').getAttribute('data-distance'));
/** Where a marker's hairline is drawn, from the strip's zero, in px. */
const drawnAt = (page, which, vertical = false) =>
  marker(page, which).evaluate((el, vertical) => {
    const s = el.parentElement.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    return (vertical ? r.top + r.height / 2 - s.top : r.left + r.width / 2 - s.left) - 16;
  }, vertical);
const near = (assert, value, expected, tolerance, what) => assert.ok(Math.abs(value - expected) <= tolerance, `${what}: ${value}, expected ${expected} ± ${tolerance}`);

/** Drags along the strip from one point to another, in mm at `ppm`. */
async function dragMm(page, from, to, ppm, vertical = false) {
  const s = await page.locator('.strip').boundingBox();
  const at = (mm) => (vertical ? [s.x + 40, s.y + PAD + mm * ppm] : [s.x + PAD + mm * ppm, s.y + 40]);
  await page.mouse.move(...at(from));
  await page.mouse.down();
  await page.mouse.move(...at((from + to) / 2), { steps: 3 });
  await page.mouse.move(...at(to), { steps: 3 });
  await page.mouse.up();
}

export default {
  async 'the guess, flagged; markers drawn at its scale, dragged and stepped with the keys'({ page, open, assert, sees, shot }) {
    await metric(page);
    await open('/ruler');
    await sees('Not calibrated: a guess from 96 px to the inch');
    await page.locator('.flag').getByText('Not calibrated').waitFor();
    assert.equal(await page.locator('.rul.v').count(), 0, 'a wide window: across');
    assert.equal(await mmOf(page, 'a'), 0);
    assert.equal(await mmOf(page, 'b'), 50);
    assert.equal(await distance(page), 50);
    assert.equal(await page.locator('[data-distance]').innerText(), '50.0 mm');
    await sees('5.00 cm');
    near(assert, await drawnAt(page, 'b'), 50 * GUESS, 0.6, 'the second marker at 50 mm');
    // The 1 cm label sits under the tenth millimetre's tick.
    const label = await page.locator('.scale text', { hasText: /^1$/ }).first().getAttribute('x');
    near(assert, Number(label), 10 * GUESS, 0.01, '1 cm');
    await shot('guess-1280', 1280);

    // Drag the second marker to 120 mm: the nearer marker follows.
    await dragMm(page, 50, 120, GUESS);
    near(assert, await mmOf(page, 'b'), 120, 0.3, 'dragged');
    near(assert, await distance(page), 120, 0.3, 'the distance');
    // A press away from both: the nearer one jumps there.
    await dragMm(page, 20, 20, GUESS);
    near(assert, await mmOf(page, 'a'), 20, 0.3, 'the first marker jumped');

    // Keys: a millimetre, ten with Shift, Home and End; snapped to whole millimetres.
    await marker(page, 'a').focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await mmOf(page, 'a'), 21);
    await page.keyboard.press('Shift+ArrowRight');
    assert.equal(await mmOf(page, 'a'), 31);
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowDown');
    assert.equal(await mmOf(page, 'a'), 29);
    await page.keyboard.press('Home');
    assert.equal(await mmOf(page, 'a'), 0);
    near(assert, await distance(page), 120, 0.3, 'Home');
    const max = Number(await marker(page, 'a').getAttribute('aria-valuemax'));
    const width = await page.locator('.strip').evaluate((el) => el.clientWidth);
    near(assert, max, (width - 2 * PAD) / GUESS, 0.1, 'the ruler is as long as the strip, less its ends');
    await page.keyboard.press('End');
    assert.equal(await mmOf(page, 'a'), Math.floor(max), 'End: the last millimetre tick');
    assert.equal(await marker(page, 'a').getAttribute('aria-valuetext'), `${Math.floor(max)}.0 mm`);
    // The markers cross: the distance stays positive.
    near(assert, await distance(page), Math.floor(max) - 120, 0.4, 'crossed');
  },

  async 'calibrating with a card: drag the edge, nudge it, Done keeps it for this screen; Cancel; Back to the guess'({ page, open, assert, sees, shot }) {
    await metric(page);
    await open('/ruler');
    await page.getByRole('button', { name: 'Calibrate with a card' }).click();
    const pull = page.getByRole('slider', { name: 'Card outline' });
    await pull.waitFor();
    await sees('Hold a bank card');
    assert.equal(Number(await page.locator('[data-draft]').getAttribute('data-draft')), Math.round(GUESS * 1000) / 1000, 'starts at the guess');
    await shot('calibrate-1280', 1280);
    await shot('calibrate-390', 390);
    // Back across once the resize is in.
    await page.locator('.rul:not(.v)').waitFor();
    // The outline's long side dragged to 428 px: 5 px a millimetre.
    const area = await page.locator('.cal').boundingBox();
    const edge = await pull.boundingBox();
    await page.mouse.move(edge.x + edge.width / 2, edge.y + edge.height / 2);
    await page.mouse.down();
    await page.mouse.move(area.x + 400, edge.y + edge.height / 2, { steps: 4 });
    await page.mouse.move(area.x + 85.6 * 5, edge.y + edge.height / 2, { steps: 4 });
    await page.mouse.up();
    near(assert, Number(await page.locator('[data-draft]').getAttribute('data-draft')), 5, 0.002, 'dragged');
    const card = await page.locator('.cal .card').boundingBox();
    near(assert, card.width, 85.6 * 5, 1, 'the outline drawn at the card’s size');
    near(assert, card.height, 53.98 * 5, 1, 'and its height');
    // Bigger: half a pixel on the long side. The keys: the same, five with Shift.
    await page.getByRole('button', { name: 'Bigger' }).click();
    near(assert, Number(await page.locator('[data-draft]').getAttribute('data-draft')), (85.6 * 5 + 0.5) / 85.6, 0.001, 'Bigger');
    await pull.focus();
    await page.keyboard.press('Shift+ArrowLeft');
    await page.keyboard.press('ArrowRight');
    near(assert, Number(await page.locator('[data-draft]').getAttribute('data-draft')), (85.6 * 5 - 4) / 85.6, 0.001, 'the keys');
    await page.getByRole('button', { name: 'Smaller' }).click();
    await page.getByRole('button', { name: 'Smaller' }).click();
    await page.getByRole('button', { name: 'Smaller' }).click();
    const set = (85.6 * 5 - 5.5) / 85.6;
    near(assert, Number(await page.locator('[data-draft]').getAttribute('data-draft')), set, 0.001, 'Smaller');

    // Cancel leaves the guess.
    await page.getByRole('button', { name: 'Cancel' }).click();
    await sees('Not calibrated: a guess');
    near(assert, await drawnAt(page, 'b'), 50 * GUESS, 0.6, 'still the guess');

    // Again, and Done: kept, the flag gone, the scale redrawn, the markers still 50 mm apart.
    await page.getByRole('button', { name: 'Calibrate with a card' }).click();
    await page.locator('.cal').waitFor();
    const at = await page.locator('.cal').boundingBox();
    const e2 = await pull.boundingBox();
    await page.mouse.move(e2.x + e2.width / 2, e2.y + e2.height / 2);
    await page.mouse.down();
    await page.mouse.move(at.x + 85.6 * 5, e2.y + e2.height / 2, { steps: 4 });
    await page.mouse.up();
    await page.getByRole('button', { name: 'Done' }).click();
    await sees('A bank card, on this screen: 5.00 px per mm');
    await sees('That’s 127 px per inch on this screen.');
    assert.equal(await page.locator('.flag').count(), 0, 'no flag once set');
    assert.equal(await distance(page), 50);
    near(assert, await drawnAt(page, 'b'), 250, 0.6, '50 mm at 5 px a millimetre');
    await shot('calibrated-1280', 1280);

    // Kept for this screen: a reload brings it back.
    const kept = await page.evaluate(() => Object.entries(localStorage).filter(([k]) => /ruler/.test(k)).map(([, v]) => JSON.parse(v)));
    assert.equal(kept.length, 1);
    const values = Object.values(kept[0].cal);
    assert.equal(values.length, 1);
    near(assert, values[0], 5, 0.002, 'the value kept');
    await page.reload();
    await page.waitForSelector('main[data-ready]');
    await sees('A bank card, on this screen: 5.00 px per mm');
    near(assert, await drawnAt(page, 'b'), 250, 0.6, 'after a reload');

    // Back to the guess.
    await page.getByRole('button', { name: 'Back to the guess' }).click();
    await sees('Not calibrated: a guess');
    near(assert, await drawnAt(page, 'b'), 50 * GUESS, 0.6, 'the guess again');
  },

  async 'inches: the shared Units setting, sixteenths, the reading'({ page, open, choose, assert, sees, shot }) {
    await metric(page);
    await open('/ruler');
    await choose('Units', 'Inches');
    await sees('Every tool now puts imperial units first');
    // The markers stay put; the reading changes units.
    assert.equal(await page.locator('[data-distance]').innerText(), '1.97 in');
    await sees('about 1 15/16 in');
    const one = await page.locator('.scale text', { hasText: /^1$/ }).first().getAttribute('x');
    near(assert, Number(one), 96, 0.01, 'an inch is 96 px on the guess');
    // Keys step a sixteenth, a quarter with Shift, onto the sixteenths.
    await marker(page, 'b').focus();
    await page.keyboard.press('ArrowRight');
    near(assert, await mmOf(page, 'b'), 2 * 25.4, 0.06, 'onto 2 in');
    await page.keyboard.press('Shift+ArrowRight');
    near(assert, await mmOf(page, 'b'), 2.25 * 25.4, 0.06, '2 1/4 in');
    await sees('about 2 1/4 in');
    await shot('inches-1280', 1280);
    // Shared: every tool reads it, and it holds across a reload.
    await page.reload();
    await page.waitForSelector('main[data-ready]');
    assert.equal(await page.getByRole('radiogroup', { name: 'Units' }).getByRole('radio', { name: 'Inches', exact: true }).getAttribute('aria-checked'), 'true');
    await choose('Units', 'Centimetres');
    await sees('Every tool now puts metric units first');
  },

  async 'on a phone the ruler runs down the long side'({ page, open, assert, shot }) {
    await page.setViewportSize({ width: 390, height: 844 });
    await metric(page);
    await open('/ruler');
    await page.locator('.rul.v').waitFor();
    assert.equal(await marker(page, 'a').getAttribute('aria-orientation'), 'vertical');
    near(assert, await drawnAt(page, 'b', true), 50 * GUESS, 0.6, 'downwards');
    await dragMm(page, 50, 90, GUESS, true);
    near(assert, await mmOf(page, 'b'), 90, 0.3, 'dragged down');
    await marker(page, 'b').focus();
    await page.keyboard.press('ArrowDown');
    assert.equal(await mmOf(page, 'b'), 91, 'Down goes along the ruler');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    assert.equal(await mmOf(page, 'b'), 89);
    await shot('phone-390', 390);
    // Turned: across again.
    await page.setViewportSize({ width: 844, height: 390 });
    await page.locator('.rul:not(.v)').waitFor();
    assert.equal(await marker(page, 'a').getAttribute('aria-orientation'), 'horizontal');
  },

  async 'German'({ page, open, assert, sees, shot }) {
    await page.addInitScript(() => localStorage.setItem('fundus:prefs', JSON.stringify({ language: 'de' })));
    await metric(page);
    await open('/ruler');
    await sees('Nicht kalibriert: geschätzt mit 96 px pro Zoll');
    await sees('Zwischen den Markierungen');
    assert.equal(await page.locator('[data-distance]').innerText(), '50,0 mm');
    await page.getByRole('button', { name: 'Mit einer Karte kalibrieren' }).click();
    await sees('Halt eine Bankkarte');
    await shot('de-390', 390);
  },

  async 'fits a phone'({ page, open, fitsPhone }) {
    await metric(page);
    await open('/ruler');
    await fitsPhone();
    await page.getByRole('button', { name: 'Calibrate with a card' }).click();
    await fitsPhone();
  },
};
