// F-803 Spirit level, fed synthetic deviceorientation events (beta, gamma) and checked against
// level.ts's own geometry: lying flat (the bubble, both axes, the slope, which side is higher), on its
// edge (the bar), Auto switching between them and the choice kept, Calibrate kept across a reload and
// forgotten, Hold; iOS's permission asked from a tap (stubbed), refused, and no sensor at all; the
// screen kept on while the sensor reads (a stubbed Wake Lock); German; a phone. WebKit headless may
// have no DeviceOrientationEvent: then it says there's no sensor.

import { upVector, toScreen, flatAngles, tiltOf, edgeAngle, slopePercent, tenth } from '../../src/tools/level/level.ts';

/** Sends `n` readings (the tool smooths them, so enough to settle). False when the browser has no
 *  orientation events at all. */
const tilt = (page, beta, gamma, n = 50) =>
  page.evaluate(
    ({ beta, gamma, n }) => {
      if (typeof DeviceOrientationEvent === 'undefined') return false;
      for (let i = 0; i < n; i++) {
        let e;
        try {
          e = new DeviceOrientationEvent('deviceorientation', { alpha: 10, beta, gamma, absolute: false });
        } catch {
          e = new Event('deviceorientation');
        }
        if (e.beta !== beta) for (const [k, v] of Object.entries({ alpha: 10, beta, gamma })) Object.defineProperty(e, k, { value: v });
        dispatchEvent(e);
      }
      return true;
    },
    { beta, gamma, n },
  );

const flat = (beta, gamma) => {
  const a = flatAngles(toScreen(upVector(beta, gamma), 0));
  return { x: tenth(a.x), y: tenth(a.y), value: tenth(tiltOf(a.x, a.y)), slope: slopePercent(tiltOf(a.x, a.y)) };
};
const edge = (beta, gamma) => {
  const e = edgeAngle(toScreen(upVector(beta, gamma), 0));
  return { down: e.down, value: tenth(e.angle), slope: slopePercent(e.angle) };
};
const reading = async (page) => Number(await page.locator('[data-reading]').getAttribute('data-reading'));
const surface = (page) => page.locator('figure.face').getAttribute('data-surface');
/** Chromium asks too (requestPermission, since 153): the motion sensors allowed, as on a phone. */
const allow = (page, engine) => (engine === 'chromium' ? page.context().grantPermissions(['accelerometer', 'gyroscope', 'magnetometer']) : null);
const hasSensor = (page) => page.evaluate(() => typeof DeviceOrientationEvent !== 'undefined');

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

export default {
  async 'lying flat: the bubble to the higher side, both axes, the slope'({ page, open, assert, sees, shot, engine }) {
    await allow(page, engine);
    await open('/spirit-level');
    if (!(await hasSensor(page))) {
      await sees('No tilt sensor here: a computer has none.');
      return;
    }
    await sees('Waiting for the tilt sensor');
    assert.ok(await page.getByRole('button', { name: 'Calibrate' }).isDisabled(), 'nothing to calibrate yet');
    await tilt(page, 2, -3);
    const want = flat(2, -3);
    await page.locator('[data-reading]').waitFor();
    assert.equal(await surface(page), 'flat');
    assert.equal(await reading(page), want.value);
    assert.equal(await page.locator('figcaption .deg').getAttribute('data-deg'), String(want.value));
    assert.equal(Number(await page.locator('.axes').getAttribute('data-x')), want.x);
    assert.equal(Number(await page.locator('.axes').getAttribute('data-y')), want.y);
    assert.ok(want.x > 0 && want.y > 0, 'gamma −3 lifts the right side, beta 2 the top');
    await sees(`${(Math.round(want.slope * 10) / 10).toFixed(1)} % slope`);
    await sees(Math.abs(want.x) >= Math.abs(want.y) ? 'Right side higher' : 'Top higher');
    // The bubble sits towards the higher side: right and up.
    const b = await page.locator('.bubble').evaluate((el) => ({ x: Number(el.getAttribute('cx')), y: Number(el.getAttribute('cy')) }));
    assert.ok(b.x > 0 && b.y < 0, `bubble at ${b.x}, ${b.y}`);
    assert.equal(await page.locator('figure.face.on').count(), 0, 'not level');
    await shot('flat-1280', 1280);
    await shot('flat-390', 390);
  },

  async 'on its edge: the bar; Auto follows the phone, a choice is kept'({ page, open, choose, assert, sees, shot, engine }) {
    await allow(page, engine);
    await open('/spirit-level');
    if (!(await tilt(page, 2, -3))) return;
    await page.locator('[data-reading]').waitFor();
    assert.equal(await surface(page), 'flat');
    // Stood up on its bottom edge, a little turned: the bar, and the left side higher.
    await tilt(page, 80, 5);
    const want = edge(80, 5);
    assert.equal(want.down, 0);
    assert.equal(await surface(page), 'edge');
    assert.equal(await reading(page), want.value);
    assert.equal(await page.locator('.axes').count(), 0, 'no axes on an edge');
    await sees(want.value > 0 ? 'Right side higher' : 'Left side higher');
    await sees(`${(Math.round(want.slope * 10) / 10).toFixed(1)} % slope`);
    await shot('edge-390', 390);
    // Upside down on its top edge: the bar turned half round.
    await tilt(page, -80, 5);
    const top = edge(-80, 5);
    assert.equal(top.down, 180);
    assert.equal(await reading(page), top.value);
    assert.match(await page.locator('.face svg g').getAttribute('transform'), /rotate\(180\)/);

    // Chosen: Flat even while it stands, kept across a reload.
    await choose('Lying', 'Flat');
    assert.equal(await surface(page), 'flat');
    await page.reload();
    await page.waitForSelector('main[data-ready]');
    assert.equal(await page.getByRole('radiogroup', { name: 'Lying' }).getByRole('radio', { name: 'Flat', exact: true }).getAttribute('aria-checked'), 'true');
    await tilt(page, 80, 5);
    assert.equal(await surface(page), 'flat');
    await choose('Lying', 'Auto');
    await tilt(page, 80, 5, 5);
    assert.equal(await surface(page), 'edge');
  },

  async 'Calibrate makes here zero, kept on this device; Forget; Hold keeps the reading'({ page, open, assert, sees, shot, engine }) {
    await allow(page, engine);
    await open('/spirit-level');
    if (!(await tilt(page, 2, -3))) return;
    await page.locator('[data-reading]').waitFor();
    await sees('Not calibrated: the sensor as it comes');
    await page.getByRole('button', { name: 'Calibrate' }).click();
    assert.equal(await reading(page), 0);
    assert.equal(await page.locator('figcaption .m').innerText(), 'LEVEL');
    assert.equal(await page.locator('figure.face.on').count(), 1, 'level: the bubble takes the mark');
    await sees('Calibrated on this device');
    await shot('level-390', 390);
    // A little more tilt reads as the difference.
    await tilt(page, 2, -5);
    const off = flat(2, -5);
    const base = flatAngles(toScreen(upVector(2, -3), 0));
    const now = flatAngles(toScreen(upVector(2, -5), 0));
    assert.equal(Number(await page.locator('.axes').getAttribute('data-x')), tenth(now.x - base.x));
    assert.equal(Number(await page.locator('.axes').getAttribute('data-y')), tenth(now.y - base.y));
    assert.ok((await reading(page)) < off.value, 'less than uncalibrated');

    // Kept for this device, across a reload.
    await page.reload();
    await page.waitForSelector('main[data-ready]');
    await tilt(page, 2, -3);
    await page.locator('[data-reading]').waitFor();
    assert.equal(await reading(page), 0);
    await sees('Calibrated on this device');

    // Hold: the reading stays while the phone moves; Go on lets it follow again.
    await tilt(page, 4, 6);
    const moved = await reading(page);
    assert.ok(moved > 1);
    await page.getByRole('button', { name: 'Hold' }).click();
    await sees('Held: the reading stays while you pick it up.');
    assert.equal(await page.getByRole('button', { name: 'Go on' }).getAttribute('aria-pressed'), 'true');
    await tilt(page, 30, -20);
    assert.equal(await reading(page), moved, 'held');
    await page.getByRole('button', { name: 'Go on' }).click();
    assert.notEqual(await reading(page), moved, 'follows again');

    // Forget: the sensor as it comes.
    await page.getByRole('button', { name: 'Forget the calibration' }).click();
    await sees('Not calibrated: the sensor as it comes');
    await tilt(page, 2, -3);
    assert.equal(await reading(page), flat(2, -3).value);
  },

  async 'iOS asks from a tap; refused; no sensor at all'({ page, open, assert, sees, engine, shot }) {
    if (engine !== 'chromium') return;
    // As iOS: asking without a tap fails; from the tap it's granted.
    await page.addInitScript(() => {
      window.__asked = 0;
      DeviceOrientationEvent.requestPermission = () => {
        window.__asked++;
        return navigator.userActivation?.isActive ? Promise.resolve(localStorage.getItem('answer') ?? 'granted') : Promise.reject(new DOMException('needs a tap', 'NotAllowedError'));
      };
    });
    await allow(page, engine);
    await open('/spirit-level');
    await page.getByRole('button', { name: 'Use the tilt sensor' }).waitFor();
    await sees('The browser asks before a page may read how the phone is tilted.');
    await shot('ask-390', 390);
    await page.getByRole('button', { name: 'Use the tilt sensor' }).click();
    await sees('Waiting for the tilt sensor');
    assert.equal(await page.evaluate(() => window.__asked), 2);
    await tilt(page, 1, 1);
    await page.locator('[data-reading]').waitFor();

    // Refused.
    await page.evaluate(() => localStorage.setItem('answer', 'denied'));
    await page.reload();
    await page.getByRole('button', { name: 'Use the tilt sensor' }).click();
    await sees('The tilt sensor wasn’t allowed.');

    // No sensor: nothing arrives (a computer), and after a moment it says so.
    await page.evaluate(() => localStorage.removeItem('answer'));
    await page.addInitScript(() => delete DeviceOrientationEvent.requestPermission);
    await page.reload();
    await page.waitForSelector('main[data-ready]');
    await sees('Waiting for the tilt sensor');
    await sees('No tilt sensor here: a computer has none.', 5000);
    assert.ok(await page.getByRole('button', { name: 'Hold' }).isDisabled());
    await shot('none-1280', 1280);
  },

  async 'the screen stays on while the sensor reads, and lets go on leaving'({ page, open, assert, sees, engine }) {
    await wakeLock(page);
    await allow(page, engine);
    await open('/spirit-level');
    if (!(await hasSensor(page))) {
      await sees('No tilt sensor here: a computer has none.');
      assert.equal(await page.getByText('The screen stays on').count(), 0, 'no sensor: no note');
      assert.deepEqual(await locks(page), { asked: 0, released: 0, held: 0 });
      return;
    }
    await sees('The screen stays on while the level is in use.');
    assert.deepEqual(await locks(page), { asked: 0, released: 0, held: 0 }, 'nothing read yet');
    await tilt(page, 1, 1);
    await page.locator('[data-reading]').waitFor();
    await page.waitForFunction(() => window.__locks.held.length === 1);
    assert.deepEqual(await locks(page), { asked: 1, released: 0, held: 1 });
    await tilt(page, 2, 1);
    assert.equal((await locks(page)).asked, 1, 'asked once, not per reading');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('figure.face') && window.__locks.held.length === 0);
  },

  async 'German'({ page, open, assert, sees, shot, engine }) {
    await page.addInitScript(() => localStorage.setItem('fundus:prefs', JSON.stringify({ language: 'de' })));
    await allow(page, engine);
    await open('/spirit-level');
    if (!(await tilt(page, 2, -3))) {
      await sees('Hier gibt es keinen Neigungssensor');
      return;
    }
    await page.locator('[data-reading]').waitFor();
    const want = flat(2, -3);
    await sees(`${want.value.toFixed(1).replace('.', ',')}°`);
    await sees('Rechts höher');
    await sees('Nicht kalibriert');
    assert.equal(await page.getByRole('radiogroup', { name: 'Liegt' }).count(), 1);
    await shot('de-390', 390);
  },

  async 'fits a phone'({ page, open, fitsPhone, engine }) {
    await allow(page, engine);
    await open('/spirit-level');
    await fitsPhone();
    if (!(await tilt(page, 80, 5))) return;
    await page.locator('[data-reading]').waitFor();
    await fitsPhone();
  },
};
