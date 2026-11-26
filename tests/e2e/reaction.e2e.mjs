// F-806 Reaction time. The wait is drawn from crypto (stubbed here to known words, so a round turns
// after exactly 1.5 s or 2 s); each time runs from the timestamp of the frame that showed yellow to
// the tap's timeStamp, checked to the millisecond with taps sent a set time after that frame. Too
// early repeats the round, a hidden page pauses it, five rounds give the median and the best, the
// colours, Space and Enter, nothing kept; German; a phone.

/** crypto's words come from window.__words first (word w → a wait of 1500 + w ms), counted. */
const words = (page, list) =>
  page.addInitScript((list) => {
    window.__words = list.slice();
    window.__drawn = 0;
    const real = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = (a) => {
      if (a instanceof Uint32Array && a.length === 1 && window.__words.length) {
        window.__drawn++;
        a[0] = window.__words.shift();
        return a;
      }
      return real(a);
    };
  }, list);

/** Once the field turns, a tap `after` ms past the frame that showed it: resolves to what the tool
 *  should say (the tap's timeStamp less that frame's), and how long the wait was from `armed`. */
const tapAfter = (page, after) =>
  page.evaluate(
    (after) =>
      new Promise((resolve) => {
        const arena = document.querySelector('.arena');
        const armed = performance.now();
        const seen = new MutationObserver(() => {
          if (arena.dataset.phase !== 'go') return;
          seen.disconnect();
          const waited = performance.now() - armed;
          // Asked for in the same task as the tool's own frame request: the same frame, the same timestamp.
          requestAnimationFrame((frame) => {
            setTimeout(() => {
              const tap = new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, pointerType: 'touch', isPrimary: true });
              arena.dispatchEvent(tap);
              resolve({ want: Math.round(tap.timeStamp - frame), waited });
            }, after);
          });
        });
        seen.observe(arena, { attributes: true, attributeFilter: ['data-phase'] });
      }),
    after,
  );

const phase = (page) => page.locator('.arena').getAttribute('data-phase');
const press = (page) => page.locator('.arena').dispatchEvent('pointerdown', { button: 0, isPrimary: true });
/** A token's colour as the page computes it. */
const token = (page, name) =>
  page.evaluate((name) => {
    const probe = document.createElement('i');
    probe.style.color = `var(${name})`;
    document.body.append(probe);
    const c = getComputedStyle(probe).color;
    probe.remove();
    return c;
  }, name);
const ground = (page) => page.locator('.arena').evaluate((el) => getComputedStyle(el).backgroundColor);

export default {
  async 'five rounds: each from the frame that showed yellow to the tap, then the median and the best'({ page, open, assert, sees, shot }) {
    await words(page, [0, 0, 500, 0, 0]);
    await open('/reaction-time');
    await sees('Tap, click or press Space to start');
    assert.equal(await phase(page), 'idle');
    assert.equal(await ground(page), await token(page, '--sunk'), 'waiting: the sunk ground');
    await shot('start-1280', 1280);
    await shot('start-390', 390);

    // The first tap waits long enough for a screenshot of the yellow.
    const gaps = [900, 180, 310, 205, 262];
    const got = [];
    for (const [i, gap] of gaps.entries()) {
      const tap = tapAfter(page, gap);
      await press(page);
      assert.equal(await phase(page), 'wait', `round ${i + 1} waits`);
      if (i === 0) {
        await sees('Wait for yellow');
        await page.waitForFunction(() => document.querySelector('.arena').dataset.phase === 'go');
        assert.equal(await ground(page), await token(page, '--mark'), 'go: the yellow');
        await shot('go-390', 390);
      }
      const { want, waited } = await tap;
      // The stubbed words: 1.5 s, and 2 s for the third.
      const wait = i === 2 ? 2000 : 1500;
      assert.ok(waited >= wait - 5 && waited < wait + 400, `round ${i + 1} waited ${Math.round(waited)} ms, not ${wait}`);
      await page.locator('.arena .time').waitFor();
      const shown = Number(await page.locator('.arena .time').getAttribute('data-time'));
      assert.equal(shown, want, `round ${i + 1}: the time from the frame to the tap`);
      assert.ok(want >= gap && want < gap + 120, `round ${i + 1}: ${want} ms for a tap ${gap} ms after the frame`);
      got.push(want);
      assert.equal(await page.locator('.rounds .t').nth(i).getAttribute('data-round'), String(want));
      if (i < 4) await sees(`Tap for round ${i + 2}`);
    }
    assert.equal(await page.evaluate(() => window.__drawn), 5, 'every wait drawn from crypto');
    assert.equal(await phase(page), 'done');
    const sorted = got.slice().sort((a, b) => a - b);
    assert.equal(Number(await page.locator('[data-median]').getAttribute('data-median')), sorted[2]);
    assert.equal(Number(await page.locator('[data-best]').getAttribute('data-best')), sorted[0]);
    assert.equal(await page.locator('[data-best]').innerText(), `${sorted[0]} ms`);
    assert.equal(await page.locator('h2 em').innerText(), '5 / 5');
    // The best round carries the column's one mark.
    assert.equal(await page.locator('.rounds li.on').count(), 1);
    assert.equal(await page.locator('.rounds li.on .t').getAttribute('data-round'), String(sorted[0]));
    await sees('Tap to start again.');
    await shot('done-1280', 1280);
    await shot('done-390', 390);

    // A tap after the fifth starts over; so does Start again.
    await press(page);
    assert.equal(await phase(page), 'wait');
    assert.equal(await page.locator('.rounds .t[data-round=""]').count(), 5);
    await page.getByRole('button', { name: 'Start again' }).waitFor({ state: 'detached' });
  },

  async 'too early says so and repeats the round; Space and Enter; Start again; a hidden page pauses'({ page, open, assert, sees }) {
    await words(page, [0, 0, 0, 0, 0, 0]);
    await open('/reaction-time');
    // Space anywhere starts, Space again before yellow is too early.
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.press('Space');
    assert.equal(await phase(page), 'wait');
    await page.keyboard.press('Space');
    assert.equal(await phase(page), 'early');
    await sees('Too early');
    await sees('This round again');
    assert.equal(await ground(page), await token(page, '--bad'), 'too early: the warning colour');
    assert.equal(await page.locator('h2 em').innerText(), '0 / 5', 'no round counted');
    // Nothing turns later: the early round's timer is gone.
    await page.waitForTimeout(1700);
    assert.equal(await phase(page), 'early');

    // Enter on the field: the round again, and this time on time.
    await page.locator('.arena').focus();
    const tap = tapAfter(page, 150);
    await page.keyboard.press('Enter');
    assert.equal(await phase(page), 'wait');
    await tap;
    await page.locator('.arena .time').waitFor();
    assert.equal(await page.locator('h2 em').innerText(), '1 / 5');
    assert.equal(await page.locator('[data-median]').count(), 0, 'no median before five');
    await sees('After five rounds');

    // A hidden page mid-wait pauses: nothing turns while it's away, and the round starts again.
    await press(page);
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
      Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    });
    assert.equal(await phase(page), 'paused');
    await sees('Paused while the page was hidden');
    await page.waitForTimeout(1700);
    assert.equal(await phase(page), 'paused');
    assert.equal(await page.locator('h2 em').innerText(), '1 / 5');

    // Space on another button is that button's: Start again clears, and isn't a tap on the field.
    await page.getByRole('button', { name: 'Start again' }).focus();
    await page.keyboard.press('Space');
    assert.equal(await phase(page), 'idle');
    assert.equal(await page.locator('h2 em').innerText(), '0 / 5');
    await page.getByRole('button', { name: 'Start again' }).waitFor({ state: 'detached' });
  },

  async 'nothing is kept between visits'({ page, open, assert }) {
    await words(page, [0, 0]);
    await open('/reaction-time');
    const tap = tapAfter(page, 120);
    await press(page);
    const { want } = await tap;
    await page.locator('.arena .time').waitFor();
    // The shell's list of recent tools names it; nothing else does, and no time is written anywhere.
    const kept = await page.evaluate((want) => {
      const all = [localStorage, sessionStorage].flatMap((s) => Object.keys(s).map((k) => [k, s.getItem(k) ?? '']));
      return all.filter(([k, v]) => k !== 'fundus:recents' && (/reaction/i.test(k + v) || v.includes(String(want)))).map(([k]) => k);
    }, want);
    assert.deepEqual(kept, []);
    await page.reload();
    await page.waitForSelector('main[data-ready]');
    assert.equal(await phase(page), 'idle');
    assert.equal(await page.locator('.rounds .t[data-round=""]').count(), 5);
  },

  async 'German'({ page, open, assert, sees, shot }) {
    await page.addInitScript(() => localStorage.setItem('fundus:prefs', JSON.stringify({ language: 'de' })));
    await words(page, [0]);
    await open('/reaction-time');
    await sees('Tippe, klicke oder drück die Leertaste zum Start');
    await press(page);
    await sees('Warte auf Gelb');
    await press(page);
    await sees('Zu früh');
    await sees('Runden');
    await sees('Nach fünf Runden');
    await shot('de-390', 390);
  },

  async 'fits a phone'({ page, open, fitsPhone }) {
    await words(page, [0]);
    await open('/reaction-time');
    await fitsPhone();
    const tap = tapAfter(page, 100);
    await press(page);
    await tap;
    await page.locator('.arena .time').waitFor();
    await fitsPhone();
  },
};
