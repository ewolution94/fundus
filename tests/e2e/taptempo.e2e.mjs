// F-307 Tap tempo. Taps sent as pointerdowns with set time stamps read to the exact tempo (the tool
// times the event, not the handler); a real mouse taps once per press, its click after it not again;
// Space, Enter and letters tap, but Space on another button is that button's; a missed tap is left
// out; two seconds without a tap start over; ½× and 2×; Copy; the tempo handed to the metronome;
// nothing kept; German; a phone.

const PAD = '.taptempo .pad';

/** `n` taps `ms` apart sent to the pad, the last one now (each moved by `wobble[i]` ms). */
const beat = (page, n, ms, wobble = []) =>
  page.evaluate(
    ({ n, ms, wobble }) => {
      const pad = document.querySelector('.taptempo .pad');
      const start = performance.now() - (n - 1) * ms;
      for (let i = 0; i < n; i++) {
        const e = new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, pointerType: 'touch', isPrimary: true });
        Object.defineProperty(e, 'timeStamp', { value: start + i * ms + (wobble[i] ?? 0) });
        pad.dispatchEvent(e);
      }
    },
    { n, ms, wobble },
  );

const tapped = (page) => page.locator('.taptempo').getAttribute('data-taps').then(Number);
const exact = (page) => page.locator('.taptempo').getAttribute('data-bpm');
const big = (page) => page.locator('.taptempo .bpm').innerText();
const WOBBLE = [0, 6, -4, 9, -7, 3, -5, 8, 0];

export default {
  async 'nine taps at 128 BPM read 128, steady; a missed tap is left out'({ page, open, assert, sees, shot, text }) {
    await open('/tap-tempo');
    await sees('From the second tap.');
    assert.equal(await big(page), '–');
    await shot('start-1280', 1280);
    await shot('start-390', 390);

    await beat(page, 9, 60000 / 128);
    assert.equal(await exact(page), '128.000');
    assert.equal(await big(page), '128');
    assert.equal(await text('.taptempo .exact'), '128.0 ± 0.0 BPM');
    assert.equal(await text('.taptempo [data-used]'), '8 counted');
    assert.equal(await page.locator('[data-steady]').getAttribute('data-steady'), 'steady');
    assert.equal(await text('#tt-tempo em'), 'Allegro');

    // Again, by hand: a little wobble, and one beat missed.
    await page.getByRole('button', { name: 'Reset' }).click();
    assert.equal(await tapped(page), 0);
    assert.equal(await big(page), '–');
    // (The wobble evens out over the gaps that count: 120 on the dot.)
    const miss = [0, 6, -4, 5, 5, -3, 4, 0];
    const at = [0, 1, 2, 3, 5, 6, 7, 8].map((b, i) => b * 500 + miss[i]);
    await page.evaluate((at) => {
      const pad = document.querySelector('.taptempo .pad');
      const start = performance.now() - at.at(-1);
      for (const t of at) {
        const e = new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, pointerType: 'touch', isPrimary: true });
        Object.defineProperty(e, 'timeStamp', { value: start + t });
        pad.dispatchEvent(e);
      }
    }, at);
    assert.equal(await big(page), '120');
    assert.equal(await text('.taptempo [data-used]'), '6 counted, 1 left out');
    assert.match(await text('.taptempo .exact'), /^120\.\d ± \d\.\d BPM$/);
    assert.match(await text('[data-steady]'), /^Steady\s+±\d+ ms a tap$/);
    await shot('reading-1280', 1280);
    await shot('reading-390', 390);
  },

  async 'a real press taps once: on pointerdown, its click after it not again'({ page, open, assert }) {
    await open('/tap-tempo');
    const box = await page.locator(PAD).boundingBox();
    for (let i = 0; i < 4; i++) {
      if (i) await page.waitForTimeout(450);
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.waitForTimeout(i === 2 ? 400 : 40);
      await page.mouse.up();
    }
    assert.equal(await tapped(page), 4, 'four presses, four taps (a long one too)');
    const bpm = Number(await exact(page));
    assert.ok(bpm > 70 && bpm < 160, `about 120 BPM (the long press's gap left out): ${bpm}`);
    // A right click is no tap.
    await page.mouse.click(box.x + 20, box.y + 20, { button: 'right' });
    assert.equal(await tapped(page), 4);
  },

  async 'Space, Enter and letters tap; on another button Space is that button'({ page, open, assert }) {
    await open('/tap-tempo');
    await page.evaluate(() => document.activeElement?.blur());
    for (const key of ['Space', 'Enter', 'a', 'K', 'z']) {
      await page.keyboard.press(key);
      await page.waitForTimeout(250);
    }
    assert.equal(await tapped(page), 5);
    await page.keyboard.press('Control+b');
    await page.keyboard.press('1');
    await page.keyboard.press('ArrowDown');
    assert.equal(await tapped(page), 5, 'no tap with a modifier, a digit or an arrow');

    // On Reset, Space presses Reset; the pad gets the focus back.
    await page.getByRole('button', { name: 'Reset' }).focus();
    await page.keyboard.press('Space');
    assert.equal(await tapped(page), 0);
    assert.ok(await page.locator(PAD).evaluate((el) => el === document.activeElement), 'the pad has the focus');
    // On the pad, Space and Enter tap once each, no click after them.
    await page.keyboard.press('Space');
    await page.waitForTimeout(250);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(350);
    assert.equal(await tapped(page), 2);
  },

  async 'two seconds without a tap: it says so, and the next tap starts over'({ page, open, assert, sees }) {
    await open('/tap-tempo');
    await beat(page, 5, 500);
    assert.equal(await big(page), '120');
    await page.getByRole('button', { name: 'Halve the tempo' }).click();
    assert.equal(await big(page), '60');
    await sees('× 1/2');
    await page.locator('.taptempo .figure.resting').waitFor({ timeout: 4000 });
    await sees('Tap to start over');
    assert.equal(await page.locator('.taptempo ~ p.sr').textContent(), '60 BPM');
    assert.equal(await big(page), '60', 'the reading stays until the next tap');
    await beat(page, 1, 0);
    assert.equal(await tapped(page), 1);
    assert.equal(await big(page), '–');
    assert.equal(await page.getByText('× 1/2').count(), 0, 'a new count starts at ×1');
  },

  async '½× and 2× within the metronome’s range; Copy'({ page, open, assert, engine, sees, clipboard }) {
    await open('/tap-tempo');
    const to = page.getByRole('button', { name: 'Metronome at this tempo' });
    assert.ok(await to.isDisabled(), 'nothing to hand on yet');
    await beat(page, 9, 60000 / 128);
    assert.ok(await to.isEnabled());
    await page.getByRole('button', { name: 'Halve the tempo' }).click();
    assert.equal(await exact(page), '64.000');
    await page.getByRole('button', { name: 'Double the tempo' }).click();
    await page.getByRole('button', { name: 'Double the tempo' }).click();
    assert.equal(await big(page), '256');
    await sees('× 2');
    await page.getByRole('button', { name: 'Double the tempo' }).click();
    assert.equal(await big(page), '512');
    assert.ok(await to.isDisabled(), '512 is past the metronome');
    await sees('The metronome goes from 30 to 300 BPM.');
    assert.ok(await page.getByRole('button', { name: 'Double the tempo' }).isDisabled(), 'no further than 999');
    await page.getByRole('button', { name: 'Halve the tempo' }).click();
    assert.equal(await big(page), '256');
    if (engine === 'chromium') {
      await page.getByRole('button', { name: 'Copy BPM' }).click();
      assert.equal(await clipboard(), '256');
    }
    // Nothing tapped is kept.
    const kept = await page.evaluate(() => Object.keys(localStorage).filter((k) => /taptempo|tap-tempo/.test(k)));
    assert.deepEqual(kept, []);
  },

  async 'Metronome at this tempo hands the BPM to F-305'({ page, open, assert, sees, base }) {
    await open('/tap-tempo');
    await beat(page, 9, 60000 / 96, WOBBLE);
    assert.equal(await big(page), '96');
    await page.getByRole('button', { name: 'Metronome at this tempo' }).click();
    await page.waitForURL(`${base}/tuner-and-metronome`);
    await page.waitForSelector('main[data-ready][data-tool="tuner"]');
    await sees('From F-307 Tap tempo');
    assert.equal(await page.getByLabel('Beats per minute', { exact: true }).inputValue(), '96');
    assert.equal(await page.locator('#tu-metronome em').innerText(), 'Andante');
  },

  async 'German, and fits a phone in both languages; the pad stays put under the thumb'({ page, open, assert, sees, fitsPhone, shot }) {
    await page.setViewportSize({ width: 390, height: 844 });
    await open('/tap-tempo');
    // Where the pad sits on the page (not in the window: a click may scroll).
    const y = () => page.locator(PAD).evaluate((el) => el.getBoundingClientRect().top + scrollY);
    const empty = await y();
    await beat(page, 2, 500);
    assert.equal(await y(), empty, 'the first reading moves nothing');
    await beat(page, 9, 500, WOBBLE);
    await page.getByRole('button', { name: 'Halve the tempo' }).click();
    assert.equal(await y(), empty, 'nor the factor');
    await page.locator('.taptempo .figure.resting').waitFor({ timeout: 4000 });
    assert.equal(await y(), empty, 'nor the pause');
    await fitsPhone();

    await page.evaluate(() => localStorage.setItem('fundus:prefs', JSON.stringify({ language: 'de' })));
    await open('/tap-tempo');
    await sees('Ab dem zweiten Tippen.');
    assert.equal(await page.locator(PAD).getAttribute('aria-label'), 'Tippfläche');
    await beat(page, 9, 500, WOBBLE);
    assert.equal(await big(page), '120');
    assert.match(await page.locator('.taptempo .exact').innerText(), /^120,\d ± \d,\d BPM$/);
    assert.match(await page.locator('[data-steady]').innerText(), /^Gleichmäßig\s+±\d+ ms je Tipper$/);
    await page.getByRole('button', { name: 'Tempo halbieren' }).click();
    await sees('Metronom in diesem Tempo');
    await sees('8 gezählt');
    await fitsPhone();
    await shot('de-390', 390);
  },
};
