// F-805 Mirror. In Chromium the fake camera: the front camera asked for, its picture playing mirrored
// (the switch turns it round), Fill and Fit, the zoom (the fake camera has none of its own, so the
// screen enlarges), the warm light frame, Freeze into a canvas in memory and back, the size it
// delivers; the stream stopped by Stop, by a hidden page and by leaving; the screen kept on while the
// camera is (a stubbed Wake Lock); the settings kept and no picture anywhere. A refused camera says so.
// WebKit has no camera headless: it says why. German; a phone.

import { lightRgb, css } from '../../src/tools/ringlight/ringlight.ts';
import { enlarged } from './preview.mjs';

/** Records what getUserMedia was asked and keeps the tracks it gave. */
const watch = (page) =>
  page.addInitScript(() => {
    window.__asked = [];
    window.__tracks = [];
    const md = navigator.mediaDevices;
    if (!md?.getUserMedia) return;
    const real = md.getUserMedia.bind(md);
    md.getUserMedia = async (c) => {
      window.__asked.push(JSON.parse(JSON.stringify(c)));
      const s = await real(c);
      window.__tracks.push(...s.getTracks());
      return s;
    };
  });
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
const live = (page) => page.evaluate(() => window.__tracks.filter((t) => t.readyState === 'live').length);
const playing = (page) => page.waitForFunction(() => {
  const v = document.querySelector('.glass video');
  return v && v.videoWidth > 0 && !v.paused && v.readyState >= 2;
});
const styleOf = (page, sel, prop) => page.locator(sel).evaluate((el, prop) => getComputedStyle(el)[prop], prop);
/** The CSS transform as written: a mirror is a matrix with −1 first. */
const matrix = async (page, sel) => {
  const t = await styleOf(page, sel, 'transform');
  return t === 'none' ? [1, 0, 0, 1, 0, 0] : t.replace(/^matrix\(|\)$/g, '').split(',').map(Number);
};

export default {
  async 'the front camera, mirrored; fill and fit; zoom; the light; the size it delivers'({ page, open, assert, sees, check, choose, engine, shot }) {
    await watch(page);
    await open('/mirror');
    await sees('The front camera, shown here and nowhere else.');
    await sees('Nothing is recorded or saved');
    await shot('off-390', 390);
    await page.getByRole('button', { name: 'Start the mirror' }).click();
    if (engine !== 'chromium') {
      // No camera headless: it says why, and offers to start again.
      await page.getByRole('alert').waitFor();
      assert.match(await page.getByRole('alert').innerText(), /camera/i);
      await page.getByRole('button', { name: 'Start the mirror' }).waitFor();
      return;
    }
    await playing(page);
    const asked = await page.evaluate(() => window.__asked[0]);
    assert.deepEqual(asked, { video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    assert.equal(await live(page), 1, 'one video track, no microphone');
    assert.deepEqual(await matrix(page, '.glass video'), [-1, 0, 0, 1, 0, 0], 'mirrored');
    assert.equal(await styleOf(page, '.glass video', 'objectFit'), 'cover', 'fills the frame');
    const size = await page.locator('.glass video').evaluate((v) => `${v.videoWidth} × ${v.videoHeight}`);
    assert.equal(await page.locator('[data-size]').innerText(), size);
    await shot('on-1280', 1280);
    await shot('on-390', 390);

    // As others see you.
    await check('Left and right swapped', false);
    assert.deepEqual(await matrix(page, '.glass video'), [1, 0, 0, 1, 0, 0]);
    await check('Left and right swapped', true);
    // Fit: the whole picture.
    await choose('Picture', 'Fit');
    assert.equal(await styleOf(page, '.glass video', 'objectFit'), 'contain');
    // Zoom 2×: the fake camera has no zoom, so the screen enlarges it.
    await page.locator('#mirror-zoom').fill('2');
    assert.equal(await page.locator('[data-zoom]').innerText(), '2.0×');
    await sees('Enlarged on the screen');
    assert.deepEqual(await matrix(page, '.glass video'), [-2, 0, 0, 2, 0, 0], 'mirrored and twice the size');
    // The warm light around it.
    await check('A warm light around it', true);
    assert.equal(await styleOf(page, '.glass', 'borderTopColor'), css(lightRgb(3200, 100)));
    await shot('lit-390', 390);

    // Kept: how it's set, not what it showed.
    await page.reload();
    await page.waitForSelector('main[data-ready]');
    assert.equal(await page.getByRole('switch', { name: 'Left and right swapped' }).getAttribute('aria-checked'), 'true');
    assert.equal(await page.getByRole('radiogroup', { name: 'Picture' }).getByRole('radio', { name: 'Fit', exact: true }).getAttribute('aria-checked'), 'true');
    assert.equal(await page.locator('[data-zoom]').innerText(), '2.0×');
    assert.equal(await page.getByRole('switch', { name: 'A warm light around it' }).getAttribute('aria-checked'), 'true');
    assert.equal(await page.locator('.glass video').count(), 0, 'the camera waits for a tap');
  },

  async 'Freeze holds a still in memory only, Live again lets it go'({ page, open, assert, sees, engine, shot }) {
    if (engine !== 'chromium') return;
    await watch(page);
    await open('/mirror');
    await page.getByRole('button', { name: 'Start the mirror' }).click();
    await playing(page);
    await page.getByRole('button', { name: 'Freeze' }).click();
    await sees('A still, held in memory only.');
    const still = await page.locator('canvas.still').evaluate((c) => {
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let lit = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 30) lit++;
      return { w: c.width, h: c.height, lit };
    });
    const v = await page.locator('.glass video').evaluate((v) => ({ w: v.videoWidth, h: v.videoHeight }));
    assert.deepEqual([still.w, still.h], [v.w, v.h], 'the frame’s own size');
    assert.ok(still.lit > still.w * still.h * 0.1, 'the still has the picture in it');
    assert.equal(await styleOf(page, '.glass video', 'visibility'), 'hidden');
    assert.deepEqual(await matrix(page, 'canvas.still'), [-1, 0, 0, 1, 0, 0], 'the still mirrored like the picture');
    await shot('frozen-1280', 1280);
    await page.getByRole('button', { name: 'Live again' }).click();
    assert.equal(await page.locator('canvas.still').count(), 0);
    await sees('Nothing is recorded or saved');
    // Nothing anywhere: only the settings are kept, no picture.
    const kept = await page.evaluate(() => [localStorage, sessionStorage].flatMap((s) => Object.keys(s).map((k) => s.getItem(k) ?? '')).join(' '));
    assert.ok(!/data:image|blob:/.test(kept), 'no picture in storage');
  },

  async 'the camera stops: Stop, a hidden page, leaving'({ page, open, assert, sees, engine }) {
    if (engine !== 'chromium') return;
    await watch(page);
    await open('/mirror');
    await page.getByRole('button', { name: 'Start the mirror' }).click();
    await playing(page);
    await page.getByRole('button', { name: 'Stop the camera' }).click();
    assert.equal(await live(page), 0, 'Stop ends the track');
    await page.getByRole('button', { name: 'Start the mirror' }).click();
    await playing(page);
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
      Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    });
    assert.equal(await live(page), 0, 'hidden: ended');
    await sees('The camera stopped while the page was hidden.');
    await page.getByRole('button', { name: 'Start again' }).click();
    await playing(page);
    assert.equal(await live(page), 1);
    // Leaving the tool.
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('.glass'));
    assert.equal(await live(page), 0, 'left: ended');
  },

  async 'the screen stays on while the camera is on'({ page, open, assert, sees, engine }) {
    await wakeLock(page);
    await watch(page);
    await open('/mirror');
    await sees('The screen stays on while the mirror is on.');
    assert.deepEqual(await locks(page), { asked: 0, released: 0, held: 0 }, 'not before the camera');
    if (engine !== 'chromium') return;
    await page.getByRole('button', { name: 'Start the mirror' }).click();
    await playing(page);
    await page.waitForFunction(() => window.__locks.held.length === 1);
    assert.deepEqual(await locks(page), { asked: 1, released: 0, held: 1 });
    // Hidden: the camera stops and the lock goes; shown again, it isn't asked for again.
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
      Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await sees('The camera stopped while the page was hidden.');
    await page.waitForTimeout(100);
    assert.deepEqual(await locks(page), { asked: 1, released: 1, held: 0 });
    await page.getByRole('button', { name: 'Start again' }).click();
    await playing(page);
    await page.waitForFunction(() => window.__locks.held.length === 1);
    // Stop lets it go, and so does leaving.
    await page.getByRole('button', { name: 'Stop the camera' }).click();
    await page.waitForFunction(() => window.__locks.held.length === 0);
    await page.getByRole('button', { name: 'Start the mirror' }).click();
    await playing(page);
    await page.waitForFunction(() => window.__locks.held.length === 1);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('.glass') && window.__locks.held.length === 0);
  },

  async 'no Wake Lock: it says so'({ page, open, sees }) {
    await page.addInitScript(() => {
      delete Navigator.prototype.wakeLock;
    });
    await open('/mirror');
    await sees('This browser can’t keep the screen on: keep it awake yourself.');
  },

  async 'a refused camera says so'({ page, open, assert, sees }) {
    await page.addInitScript(() => {
      if (!navigator.mediaDevices) return;
      navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no', 'NotAllowedError'));
    });
    await open('/mirror');
    await page.getByRole('button', { name: 'Start the mirror' }).click();
    if (!(await page.evaluate(() => !!navigator.mediaDevices))) {
      await sees('This browser can’t use a camera on this page.');
      return;
    }
    await sees('The camera wasn’t allowed.');
    assert.equal(await page.getByRole('button', { name: 'Start the mirror' }).count(), 1);
  },

  async 'German'({ page, open, sees, shot }) {
    await page.addInitScript(() => localStorage.setItem('fundus:prefs', JSON.stringify({ language: 'de' })));
    await open('/mirror');
    await sees('Die Frontkamera, hier gezeigt und nirgendwo sonst.');
    await sees('Nichts wird aufgenommen');
    await page.getByRole('switch', { name: 'Links und rechts vertauscht' }).waitFor();
    await shot('de-390', 390);
  },

  async 'fits a phone'({ page, open, engine, check, fitsPhone }) {
    await open('/mirror');
    await check('A warm light around it', true);
    await fitsPhone();
    if (engine !== 'chromium') return;
    await page.getByRole('button', { name: 'Start the mirror' }).click();
    await playing(page);
    await fitsPhone();
  },

  async 'a still opens large, turned like the mirror'({ page, open, assert, engine }) {
    if (engine !== 'chromium') return;
    await watch(page);
    await open('/mirror');
    await page.getByRole('button', { name: 'Start the mirror' }).click();
    await playing(page);
    await page.getByRole('button', { name: 'Freeze' }).click();
    const v = await page.locator('.glass video').evaluate((v) => [v.videoWidth, v.videoHeight]);
    const big = await enlarged(page);
    assert.match(big.what, /Still from the mirror/);
    assert.deepEqual(big.size, v);
    assert.equal(new URL(page.url()).pathname, '/mirror', 'Esc closed the lightbox, not the tool');
  },
};
