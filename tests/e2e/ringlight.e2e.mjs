// F-804 Ring light. The colour on screen is ringlight.ts's for the temperature and brightness set (the
// preview and the light itself); Turn on covers the window, keeps the screen on (a stubbed Wake Lock,
// asked again when the page shows again), takes the keys, fades its controls after 3 s and brings them
// back on a mouse move or a tap; Esc turns it off and focus comes home; the Frame; full screen where
// the browser has it; the settings kept; no Wake Lock; German; a phone.

import { lightRgb, css } from '../../src/tools/ringlight/ringlight.ts';

/** A Wake Lock that counts: asked, released, and the sentinels still held. */
const wakeLock = (page) =>
  page.addInitScript(() => {
    window.__locks = { asked: 0, released: 0, held: [] };
    const fake = {
      request: async (type) => {
        window.__locks.asked++;
        const s = new EventTarget();
        s.type = type;
        s.released = false;
        s.release = async () => {
          if (s.released) return;
          s.released = true;
          window.__locks.released++;
          window.__locks.held = window.__locks.held.filter((x) => x !== s);
          s.dispatchEvent(new Event('release'));
        };
        window.__locks.held.push(s);
        return s;
      },
    };
    Object.defineProperty(Navigator.prototype, 'wakeLock', { get: () => fake, configurable: true });
  });
const locks = (page) => page.evaluate(() => ({ asked: window.__locks.asked, released: window.__locks.released, held: window.__locks.held.length }));

/** As on the iPhone: no Fullscreen API (and the tests change the viewport, which full screen forbids). */
const noFullscreen = (page) =>
  page.addInitScript(() => {
    Object.defineProperty(Document.prototype, 'fullscreenEnabled', { get: () => false });
    Object.defineProperty(Document.prototype, 'webkitFullscreenEnabled', { get: () => false });
  });

const stage = (page) => page.getByRole('dialog', { name: 'Ring light' });
const bg = (locator) => locator.evaluate((el) => getComputedStyle(el).backgroundColor);
const borderOf = (locator) => locator.evaluate((el) => getComputedStyle(el).borderTopColor);
const setRange = (page, id, value) =>
  page.locator(`#${id}`).evaluate((el, value) => {
    el.value = String(value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);

export default {
  async 'the light at the colour set; on, the keys, the controls fade and come back; Esc; kept'({ page, open, assert, sees, shot }) {
    await wakeLock(page);
    await noFullscreen(page);
    await open('/ring-light');
    await sees('A page can’t turn up the screen itself');
    await sees('The screen stays on while the light is on.');
    // The default: 4,500 K at full brightness.
    assert.equal(await page.locator('[data-kelvin]').innerText(), '4,500 K');
    assert.equal(await bg(page.locator('.preview')), css(lightRgb(4500, 100)));
    await setRange(page, 'rl-k', 3200);
    await setRange(page, 'rl-l', 60);
    assert.equal(await page.locator('[data-kelvin]').innerText(), '3,200 K');
    assert.equal(await page.locator('[data-level]').innerText(), '60 %');
    assert.equal(await page.getByLabel('Colour').getAttribute('aria-valuetext'), '3,200 kelvin, warm');
    const want = css(lightRgb(3200, 60));
    assert.equal(await page.locator('[data-colour]').getAttribute('data-colour'), want);
    assert.equal(await bg(page.locator('.preview')), want);
    await shot('set-1280', 1280);
    await shot('set-390', 390);

    await page.getByRole('button', { name: 'Turn on' }).click();
    await stage(page).waitFor();
    assert.equal(await bg(stage(page)), want, 'the light is the colour');
    const box = await stage(page).boundingBox();
    assert.deepEqual([box.x, box.y, box.width, box.height], [0, 0, 1280, 900], 'the whole window');
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY), 'hidden', 'the page behind doesn’t scroll');
    assert.deepEqual(await locks(page), { asked: 1, released: 0, held: 1 });
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')), 'Ring light', 'focus on the light');
    await shot('on-1280', 1280);

    // The keys: right and left the colour, up and down the brightness.
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowDown');
    assert.equal(await page.locator('.stage [data-kelvin]').innerText(), '3,300 K');
    assert.equal(await page.locator('.stage [data-level]').innerText(), '65 %');
    assert.equal(await bg(stage(page)), css(lightRgb(3300, 65)));

    // The controls fade after 3 s, and a mouse that moves brings them back.
    await page.waitForTimeout(3300);
    assert.equal(await page.locator('.stage .bar.hide').count(), 1, 'faded');
    assert.equal(await page.locator('.stage.idle').count(), 1, 'the pointer hides too');
    await shot('faded-390', 390);
    await page.mouse.move(400, 300);
    await page.mouse.move(420, 310);
    assert.equal(await page.locator('.stage .bar.hide').count(), 0, 'back on a move');
    await page.waitForTimeout(3300);
    assert.equal(await page.locator('.stage .bar.hide').count(), 1);
    // A tap brings them back too.
    await page.mouse.click(640, 200);
    assert.equal(await page.locator('.stage .bar.hide').count(), 0, 'back on a tap');

    // Tab stays on the light's own controls.
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press('Tab');
      assert.ok(await page.evaluate(() => !!document.activeElement?.closest('.stage')), `Tab ${i + 1} stays on the light`);
    }

    // Esc: off, the lock let go, focus home on Turn on.
    await page.keyboard.press('Escape');
    await stage(page).waitFor({ state: 'detached' });
    assert.deepEqual(await locks(page), { asked: 1, released: 1, held: 0 });
    await page.waitForFunction(() => document.activeElement?.textContent?.trim() === 'Turn on');
    assert.notEqual(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY), 'hidden');
    assert.ok(page.url().endsWith('/ring-light'), 'Esc didn’t leave the tool');

    // Kept.
    await page.reload();
    await page.waitForSelector('main[data-ready]');
    assert.equal(await page.locator('[data-kelvin]').innerText(), '3,300 K');
    assert.equal(await page.locator('[data-level]').innerText(), '65 %');
  },

  async 'the screen kept on again when the page shows again; the Frame; Off'({ page, open, choose, assert, shot }) {
    await wakeLock(page);
    await noFullscreen(page);
    await open('/ring-light');
    await choose('Shape', 'Frame');
    assert.equal(await page.locator('.preview.ring').count(), 1);
    await page.getByRole('button', { name: 'Turn on' }).click();
    await stage(page).waitFor();
    assert.equal(await page.locator('.stage.ring').count(), 1);
    // The light along the edges, the middle dark.
    const want = css(lightRgb(4500, 100));
    assert.equal(await borderOf(page.locator('.stage .glow')), want);
    assert.notEqual(await bg(stage(page)), want);
    await shot('frame-1280', 1280);
    await shot('frame-390', 390);

    // Hidden: the browser lets the lock go; shown again: asked again.
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
      for (const s of window.__locks.held.slice()) s.release();
    });
    assert.deepEqual(await locks(page), { asked: 1, released: 1, held: 0 });
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForFunction(() => window.__locks.asked === 2);
    assert.deepEqual(await locks(page), { asked: 2, released: 1, held: 1 });

    // The whole screen from the light's own controls, then Off.
    await page.getByRole('button', { name: 'Whole screen' }).click();
    assert.equal(await page.locator('.stage.ring').count(), 0);
    assert.equal(await bg(stage(page)), want);
    await page.getByRole('button', { name: 'Turn off' }).click();
    await stage(page).waitFor({ state: 'detached' });
    assert.deepEqual(await locks(page), { asked: 2, released: 2, held: 0 });
    // Leaving the tool with the light on lets the lock go too.
    await page.getByRole('button', { name: 'Turn on' }).click();
    await stage(page).waitFor();
    // (The phone's back gesture: the router follows popstate home.)
    await page.evaluate(() => {
      history.pushState(null, '', '/');
      dispatchEvent(new PopStateEvent('popstate'));
    });
    await page.waitForFunction(() => window.__locks.held.length === 0 && !document.querySelector('.stage'));
    assert.notEqual(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY), 'hidden', 'the page scrolls again');
  },

  async 'full screen where the browser has it'({ page, open, assert, engine }) {
    if (engine !== 'chromium') return;
    await open('/ring-light');
    await page.getByRole('button', { name: 'Turn on' }).click();
    await stage(page).waitFor();
    await page.waitForFunction(() => document.fullscreenElement?.classList.contains('stage'));
    // Leaving full screen (the browser's own Esc) turns it off.
    await page.evaluate(() => document.exitFullscreen());
    await stage(page).waitFor({ state: 'detached' });
    // A frame stays in the window, so the call's window can sit in front.
    await page.getByRole('radiogroup', { name: 'Shape' }).getByRole('radio', { name: 'Frame', exact: true }).click();
    await page.getByRole('button', { name: 'Turn on' }).click();
    await stage(page).waitFor();
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => document.fullscreenElement), null);
    await page.keyboard.press('Escape');
    await stage(page).waitFor({ state: 'detached' });
  },

  async 'no Wake Lock: it says so'({ page, open, sees }) {
    await page.addInitScript(() => {
      delete Navigator.prototype.wakeLock;
    });
    await open('/ring-light');
    await sees('This browser can’t keep the screen on: keep it awake yourself.');
  },

  async 'German'({ page, open, assert, sees, shot }) {
    await page.addInitScript(() => localStorage.setItem('fundus:prefs', JSON.stringify({ language: 'de' })));
    await noFullscreen(page);
    await open('/ring-light');
    await sees('Eine Seite kann den Bildschirm nicht selbst heller machen');
    assert.equal(await page.locator('[data-kelvin]').innerText(), '4.500 K');
    await page.getByRole('button', { name: 'Einschalten' }).click();
    await page.getByRole('dialog', { name: 'Ringlicht' }).waitFor();
    await sees('Tippen für die Regler');
    await shot('de-390', 390);
  },

  async 'fits a phone'({ page, open, fitsPhone }) {
    await noFullscreen(page);
    await open('/ring-light');
    await fitsPhone();
    await page.getByRole('radiogroup', { name: 'Shape' }).getByRole('radio', { name: 'Frame', exact: true }).click();
    await page.getByRole('button', { name: 'Turn on' }).click();
    await stage(page).waitFor();
    await fitsPhone();
  },
};
