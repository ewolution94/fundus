// F-801 Test a used device. The checklist (one check open at a time; OK and Skip go on to the next
// open one, a problem asks what's wrong), the device's facts and the summary that Copy takes; then
// each check: the screen's colour fields in a full-window stage (keys, taps, Esc), the touch grid
// filled under the pointer with several pointers at once, the keyboard drawn by event.code, the
// speakers' sides through a stereo panner, the microphone's five seconds and the cameras (Chromium's
// fake devices; stopped when the check closes; WebKit says why it can't), vibration and the motion
// sensors (synthetic readings). German; a phone.

import path from 'node:path';
import { fileURLToPath } from 'node:url';

const results = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../test-results');
const dark = process.argv.includes('--dark');

/** Records what getUserMedia was asked and keeps the tracks it gave, the panners made and the sounds played. */
const watch = (page) =>
  page.addInitScript(() => {
    window.__asked = [];
    window.__tracks = [];
    window.__pans = [];
    window.__played = 0;
    const md = navigator.mediaDevices;
    if (md?.getUserMedia) {
      const real = md.getUserMedia.bind(md);
      md.getUserMedia = async (c) => {
        window.__asked.push(JSON.parse(JSON.stringify(c)));
        const s = await real(c);
        window.__tracks.push(...s.getTracks());
        return s;
      };
    }
    const Ctx = window.AudioContext;
    if (Ctx?.prototype.createStereoPanner) {
      const make = Ctx.prototype.createStereoPanner;
      Ctx.prototype.createStereoPanner = function () {
        const p = make.call(this);
        window.__pans.push(p);
        return p;
      };
    }
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (this instanceof HTMLAudioElement) window.__played++;
      return play.call(this);
    };
  });
const live = (page) => page.evaluate(() => window.__tracks.filter((t) => t.readyState === 'live').length);

/** As on the iPhone: no Fullscreen API (and the tests change the viewport, which full screen forbids). */
const noFullscreen = (page) =>
  page.addInitScript(() => {
    Object.defineProperty(Document.prototype, 'fullscreenEnabled', { get: () => false });
    Object.defineProperty(Document.prototype, 'webkitFullscreenEnabled', { get: () => false });
  });

const row = (page, id) => page.locator(`#dt-row-${id}`);
const isOpen = async (page, id) => (await row(page, id).getAttribute('aria-expanded')) === 'true';
const statusOf = (page, id) => page.locator(`li[data-check="${id}"]`).getAttribute('data-status');
const verdict = (page, id, name) => page.locator(`li[data-check="${id}"] .verdict`).getByRole('button', { name, exact: true }).click();
const summary = (page) => page.locator('[data-summary]').innerText();
/** Opens a check by its row, if it isn't open. */
async function openCheck(page, id) {
  if (!(await isOpen(page, id))) await row(page, id).click();
}
const fieldColour = (page) => page.locator('.field-paint').evaluate((el) => getComputedStyle(el).backgroundColor);

export default {
  async 'the checklist: one open at a time, OK and Skip go on, a problem asks what’s wrong; the facts, the summary, Copy'({ page, open, assert, sees, engine, shot, clipboard }) {
    await open('/test-a-device');
    assert.ok(await isOpen(page, 'screen'), 'the first check is open');
    assert.equal(await page.locator('[data-done]').innerText(), '0 of 8 done');
    // The facts: this window, and the summary opens with them.
    await sees('1280 × 900 px');
    const date = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'Europe/Berlin' }).format(new Date());
    let text = await summary(page);
    assert.ok(text.startsWith(`Used device test, ${date}\n\nScreen: `), text.slice(0, 80));
    assert.match(text, /^Window: 1280 × 900 px$/m);
    assert.match(text, /^Pixel ratio: 1$/m);
    assert.match(text, /^Motion sensors: Not tested$/m);
    await shot('start-1280', 1280);
    await shot('start-390', 390);

    await verdict(page, 'screen', 'OK');
    assert.equal(await statusOf(page, 'screen'), 'ok');
    assert.ok(await isOpen(page, 'touch'), 'on to Touch');
    assert.ok(!(await isOpen(page, 'screen')));
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'dt-row-touch', 'focus on the next row');
    await verdict(page, 'touch', 'Skip');
    assert.ok(await isOpen(page, 'keys'));
    // A problem: what's wrong, then on with Enter.
    await verdict(page, 'keys', 'Problem');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'dt-note-keys');
    await page.keyboard.type('the F5 key sticks');
    assert.ok(await isOpen(page, 'keys'), 'stays open while it’s written');
    await page.keyboard.press('Enter');
    assert.ok(await isOpen(page, 'speakers'));
    assert.equal(await page.locator('[data-done]').innerText(), '3 of 8 done');
    text = await summary(page);
    assert.match(text, /^Screen: OK$/m);
    assert.match(text, /^Touch: Skipped$/m);
    assert.match(text, /^Keys: Problem – the F5 key sticks$/m);
    assert.match(text, /^Speakers: Not tested$/m);

    // Back to one that's done: its verdict shows, and changes.
    await row(page, 'screen').click();
    assert.ok(await isOpen(page, 'screen') && !(await isOpen(page, 'speakers')), 'one at a time');
    assert.equal(await page.locator('li[data-check="screen"] .verdict').getByRole('button', { name: 'OK', exact: true }).getAttribute('aria-pressed'), 'true');
    await verdict(page, 'screen', 'Problem');
    await page.keyboard.type('a dead pixel top left');
    await page.locator('li[data-check="screen"]').getByRole('button', { name: 'Next check' }).click();
    assert.ok(await isOpen(page, 'speakers'), 'on to the next still open');
    for (const id of ['speakers', 'mic', 'cameras', 'vibration', 'motion']) await verdict(page, id, id === 'speakers' ? 'OK' : 'Skip');
    await sees('Every check is marked.');
    assert.equal(await page.locator('[data-done]').innerText(), '8 of 8 done');
    assert.equal(await page.locator('li.check.open').count(), 0, 'none open at the end');
    text = await summary(page);
    assert.match(text, /^Screen: Problem – a dead pixel top left$/m);
    assert.match(text, /^Speakers: OK$/m);
    assert.match(text, /^Motion sensors: Skipped$/m);
    await shot('done-1280', 1280);
    await shot('done-390', 390);

    if (engine === 'chromium') {
      await page.getByRole('button', { name: 'Copy the checklist' }).click();
      assert.equal(await clipboard(), text);
    }
    // Nothing kept.
    await page.reload();
    await page.waitForSelector('main[data-ready]');
    assert.equal(await page.locator('[data-done]').innerText(), '0 of 8 done');
  },

  async 'screen: the colours in turn over the whole window; keys, taps, back, Esc'({ page, open, assert, sees, shot }) {
    await noFullscreen(page);
    await open('/test-a-device');
    await page.getByRole('button', { name: 'Show the colours' }).click();
    const stage = page.getByRole('dialog', { name: 'Screen test' });
    await stage.waitFor();
    const box = await page.locator('.field-paint').boundingBox();
    assert.deepEqual([box.x, box.y, box.width, box.height], [0, 0, 1280, 900], 'the whole window');
    assert.equal(await page.locator('.field-paint').getAttribute('data-field'), 'white');
    assert.equal(await fieldColour(page), 'rgb(255, 255, 255)');
    await sees('1 of 7 · White');
    await page.keyboard.press('Space');
    assert.equal(await fieldColour(page), 'rgb(0, 0, 0)');
    await page.keyboard.press('ArrowRight');
    assert.equal(await fieldColour(page), 'rgb(255, 0, 0)');
    await page.keyboard.press('ArrowLeft');
    assert.equal(await page.locator('.field-paint').getAttribute('data-field'), 'black');
    await page.mouse.click(600, 500);
    assert.equal(await page.locator('.field-paint').getAttribute('data-field'), 'red');
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowRight');
    assert.equal(await fieldColour(page), 'rgb(0, 0, 255)');
    await page.keyboard.press('ArrowRight');
    assert.equal(await fieldColour(page), 'rgb(128, 128, 128)');
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.locator('.field-paint').getAttribute('data-field'), 'gradient');
    assert.match(await page.locator('.field-paint').evaluate((el) => getComputedStyle(el).backgroundImage), /linear-gradient/);
    await shot('gradient-390', 390);
    // The label fades; the field stays.
    await page.waitForTimeout(1800);
    assert.equal(await page.locator('.chrome.hide').count(), 1);
    // Past the last: closed, and the check says so.
    await page.keyboard.press('ArrowRight');
    await stage.waitFor({ state: 'detached' });
    await sees('All 7 seen.');
    assert.equal(await page.evaluate(() => document.activeElement?.textContent?.trim()), 'Show them again');
    // Esc closes it at once, and doesn't leave the tool.
    await page.getByRole('button', { name: 'Show them again' }).click();
    await stage.waitFor();
    // Tab stays on the stage (its one control, Close).
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')), 'Close', `Tab ${i + 1}`);
    }
    await page.keyboard.press('Escape');
    await stage.waitFor({ state: 'detached' });
    assert.ok(page.url().endsWith('/test-a-device'));
  },

  async 'screen in full screen where the browser has it'({ page, open, engine }) {
    if (engine !== 'chromium') return;
    await open('/test-a-device');
    await page.getByRole('button', { name: 'Show the colours' }).click();
    await page.waitForFunction(() => !!document.fullscreenElement);
    // Leaving full screen closes it.
    await page.evaluate(() => document.exitFullscreen());
    await page.getByRole('dialog', { name: 'Screen test' }).waitFor({ state: 'detached' });
  },

  async 'touch: the grid fills under the pointer, fingers counted, the result in the summary'({ page, open, assert }) {
    await noFullscreen(page);
    await open('/test-a-device');
    await row(page, 'touch').click();
    await page.getByRole('button', { name: 'Start the touch grid' }).click();
    await page.getByRole('dialog', { name: 'Touch test' }).waitFor();
    const tally = page.locator('[data-percent]');
    assert.equal(await tally.getAttribute('data-percent'), '0');
    // One stroke across the top row: its 29 cells of 29 × 20.
    await page.mouse.move(5, 22);
    await page.mouse.down();
    await page.mouse.move(1275, 22, { steps: 6 });
    await page.mouse.up();
    assert.equal(await tally.getAttribute('data-percent'), String(Math.round((29 / (29 * 20)) * 100)));
    // What's on screen only: a whole-page shot resizes the window, and a new size is a new grid.
    await page.screenshot({ path: path.join(results, `devicetest-touch-1280${dark ? '-dark' : ''}.png`) });
    // A small resize (a toolbar) keeps what's filled.
    await page.setViewportSize({ width: 1280, height: 880 });
    await page.waitForTimeout(100);
    assert.equal(await tally.getAttribute('data-percent'), String(Math.round((29 / (29 * 20)) * 100)));
    await page.setViewportSize({ width: 1280, height: 900 });
    // Three pointers down at once.
    await page.locator('canvas.grid').evaluate((c) => {
      const at = (id, x, y, type) => c.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, bubbles: true, cancelable: true, pointerType: 'touch', isPrimary: id === 11 }));
      at(11, 100, 300, 'pointerdown');
      at(12, 400, 300, 'pointerdown');
      at(13, 700, 300, 'pointerdown');
      for (const id of [11, 12, 13]) at(id, 100, 300, 'pointerup');
    });
    assert.equal(await tally.getAttribute('data-most'), '3');
    // The rest, row by row: the whole grid.
    await page.mouse.move(5, 66);
    await page.mouse.down();
    for (let r = 1; r < 20; r++) {
      const y = r * 45 + 22;
      await page.mouse.move(r % 2 ? 1275 : 5, y, { steps: 6 });
      if (r < 19) await page.mouse.move(r % 2 ? 1275 : 5, y + 45, { steps: 2 });
    }
    await page.mouse.up();
    await page.waitForFunction(() => document.querySelector('[data-percent]')?.dataset.percent === '100');
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    await page.locator('[data-touch-result]').waitFor();
    assert.equal(await page.locator('[data-touch-result]').innerText(), '100 % of the grid, up to 3 at once');
    assert.match(await summary(page), /^Touch: Not tested \(100 % of the grid, up to 3 at once\)$/m);
    assert.equal(await page.evaluate(() => document.activeElement?.textContent?.trim()), 'Start it again');
  },

  async 'keys: each lights where it is, by code; not the page’s own keys; Esc twice lets go'({ page, open, assert, sees, shot }) {
    await open('/test-a-device');
    await row(page, 'keys').click();
    const board = page.getByRole('application', { name: 'Keyboard test: press the keys' });
    await board.click();
    await sees('Listening: Esc twice in a row lets go');
    for (const k of ['a', 'Digit1', 'ShiftLeft', 'ArrowUp', 'Space', 'Slash', 'Tab', 'NumpadEnter']) await page.keyboard.press(k);
    for (const code of ['KeyA', 'Digit1', 'ShiftLeft', 'ArrowUp', 'Space', 'Slash', 'Tab']) assert.equal(await page.locator(`.key.on[data-code="${code}"]`).count(), 1, code);
    assert.equal(await page.locator('[data-keys]').innerText(), '8 keys pressed');
    await sees('A · KeyA');
    // A key the drawing hasn't: listed apart.
    await page.locator('.log dd', { hasText: /^NumpadEnter$/ }).waitFor();
    // The page's own keys don't fire: / didn't open the search, Tab didn't leave.
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('role')), 'application');
    // A held key shows while it's down.
    await page.keyboard.down('KeyZ');
    assert.equal(await page.locator('.key.held[data-code="KeyZ"]').count(), 1, 'Z held');
    await page.keyboard.up('KeyZ');
    assert.equal(await page.locator('.key.held').count(), 0);
    await shot('keys-1280', 1280);
    await shot('keys-390', 390);
    // One Esc is a key like the others; two in a row let go.
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.key.on[data-code="Escape"]').count(), 1, 'Esc lit');
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('role')), 'application');
    await page.keyboard.press('Escape');
    assert.notEqual(await page.evaluate(() => document.activeElement?.getAttribute('role')), 'application');
    await sees('Click here, then press the keys');
    assert.ok(page.url().endsWith('/test-a-device'), 'still in the tool');
    assert.match(await summary(page), /^Keys: Not tested \(10 keys pressed\)$/m);
  },

  async 'speakers: left, right, both, the bass sweep, Stop'({ page, open, assert, sees }) {
    await watch(page);
    await open('/test-a-device');
    await row(page, 'speakers').click();
    const pan = () => page.evaluate(() => window.__pans.at(-1)?.pan.value);
    await page.getByRole('button', { name: 'Left', exact: true }).click();
    assert.equal(await page.locator('[data-playing]').getAttribute('data-playing'), 'left');
    assert.equal(await page.getByRole('button', { name: 'Left', exact: true }).getAttribute('aria-pressed'), 'true');
    await sees('Playing: Left');
    if (await page.evaluate(() => window.__pans.length)) {
      assert.equal(await pan(), -1);
      await page.getByRole('button', { name: 'Right', exact: true }).click();
      assert.equal(await pan(), 1);
      await page.getByRole('button', { name: 'Both', exact: true }).click();
      assert.equal(await pan(), 0);
    }
    // The tones end by themselves.
    await page.waitForFunction(() => document.querySelector('[data-playing]')?.dataset.playing === '', null, { timeout: 3000 });
    await page.getByRole('button', { name: 'Bass sweep' }).click();
    await page.waitForTimeout(1200);
    assert.equal(await page.locator('[data-playing]').getAttribute('data-playing'), 'sweep', 'the sweep runs 8 s');
    await page.getByRole('button', { name: 'Stop', exact: true }).click();
    assert.equal(await page.locator('[data-playing]').getAttribute('data-playing'), '');
  },

  async 'microphone: five seconds recorded with the level, played back; the microphone stops'({ page, open, assert, sees, engine, shot }) {
    await watch(page);
    await open('/test-a-device');
    await row(page, 'mic').click();
    await page.getByRole('button', { name: 'Record 5 seconds' }).click();
    if (engine !== 'chromium') {
      await page.getByRole('alert').waitFor();
      assert.match(await page.getByRole('alert').innerText(), /microphone/i);
      return;
    }
    await sees('Recording…');
    assert.deepEqual(await page.evaluate(() => window.__asked[0]), { audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, video: false });
    assert.equal(await live(page), 1);
    await shot('mic-390', 390);
    await page.getByRole('button', { name: 'Play it back' }).waitFor({ timeout: 9000 });
    assert.equal(await live(page), 0, 'the microphone goes after five seconds');
    const size = Number(await page.locator('[data-size]').getAttribute('data-size'));
    const peak = Number(await page.locator('[data-peak]').getAttribute('data-peak'));
    assert.ok(size > 1000, `a recording of ${size} bytes`);
    assert.ok(peak > -60 && peak <= 0, `the fake microphone’s beep: ${peak} dB`);
    const db = String(peak).replace('-', '−');
    await sees(`Level: loudest ${db} dB`);
    await sees('Kept in this page only');
    assert.match(await summary(page), new RegExp(`^Microphone: Not tested \\(loudest ${db} dB\\)$`, 'm'));
    await page.getByRole('button', { name: 'Play it back' }).click();
    assert.equal(await page.evaluate(() => window.__played), 1);
    await page.getByRole('button', { name: 'Stop', exact: true }).click();
    await page.getByRole('button', { name: 'Play it back' }).waitFor();
    // Closing the check while it records: the microphone stops at once.
    await page.getByRole('button', { name: 'Record again' }).click();
    await sees('Recording…');
    assert.equal(await live(page), 1);
    await row(page, 'mic').click();
    assert.equal(await live(page), 0, 'closed: ended');
  },

  async 'cameras: each found and shown with its size; stopped when the check closes'({ page, open, assert, sees, engine, shot }) {
    await watch(page);
    await open('/test-a-device');
    await row(page, 'cameras').click();
    await page.getByRole('button', { name: 'Find the cameras' }).click();
    if (engine !== 'chromium') {
      await page.getByRole('alert').waitFor();
      assert.match(await page.getByRole('alert').innerText(), /camera/i);
      return;
    }
    await page.waitForFunction(() => document.querySelector('.cams [data-size]')?.dataset.size);
    const size = await page.locator('.cams [data-size]').first().getAttribute('data-size');
    const v = await page.locator('.view video').evaluate((v) => `${v.videoWidth}x${v.videoHeight}`);
    assert.equal(size, v);
    assert.equal(await live(page), 1);
    const name = (await page.locator('.cams .name').first().innerText()).trim();
    assert.match(await summary(page), new RegExp(`^Cameras: Not tested \\(1 camera, ${name} ${size.replace('x', ' × ')}\\)$`, 'm'));
    await sees('Nothing is recorded: the picture stays on this screen.');
    await shot('cameras-390', 390);
    await page.locator('.cams').getByRole('button', { name: 'Stop' }).click();
    assert.equal(await live(page), 0, 'Stop ends it');
    await page.locator('.cams').getByRole('button', { name: 'Show' }).click();
    await page.locator('.view video').waitFor();
    await page.waitForFunction(() => window.__tracks.filter((t) => t.readyState === 'live').length === 1);
    await row(page, 'cameras').click();
    assert.equal(await live(page), 0, 'closed: ended');
  },

  async 'vibration where there is one; the motion sensors counted'({ page, open, assert, sees, engine }) {
    if (engine === 'chromium') await page.context().grantPermissions(['accelerometer', 'gyroscope', 'magnetometer']);
    await open('/test-a-device');
    await row(page, 'vibration').click();
    if (await page.evaluate(() => typeof navigator.vibrate === 'function')) {
      await page.getByRole('button', { name: 'Vibrate' }).click();
      await page.getByText(/^(Sent\. Did you feel it\?|The browser didn’t vibrate)/).waitFor();
    } else await page.locator('[data-vibrate="none"]').waitFor();

    await row(page, 'motion').click();
    await page.getByRole('button', { name: 'Listen for 3 seconds' }).click();
    await sees('Listening…');
    const sent = await page.evaluate(async () => {
      if (typeof DeviceOrientationEvent === 'undefined') return false;
      await new Promise((r) => setTimeout(r, 300));
      // WebKit has the events but won't let a page make them: a plain Event wearing their fields.
      const make = (C, type, fields) => {
        let e;
        try {
          e = new C(type, fields);
        } catch {
          e = new Event(type);
          for (const [k, v] of Object.entries(fields)) Object.defineProperty(e, k, { value: v });
        }
        return e;
      };
      for (let i = 0; i < 12; i++) {
        dispatchEvent(make(DeviceOrientationEvent, 'deviceorientation', { alpha: 0, beta: 10 + i, gamma: -4 }));
        if (i < 7) dispatchEvent(make(typeof DeviceMotionEvent === 'undefined' ? Event : DeviceMotionEvent, 'devicemotion', { accelerationIncludingGravity: { x: 0, y: 3, z: 9 }, interval: 16 }));
      }
      return true;
    });
    await page.getByRole('button', { name: 'Listen again' }).waitFor({ timeout: 5000 });
    if (!sent) {
      await sees('No readings arrived');
      return;
    }
    assert.equal(await page.locator('[data-orientation]').getAttribute('data-orientation'), '12');
    await sees('front to back 21.0° · side to side −4.0°');
    assert.equal(await page.locator('[data-motion]').getAttribute('data-motion'), '7');
    await sees(`${(Math.round(Math.hypot(3, 9) * 10) / 10).toFixed(1)} m/s² with gravity`);
    assert.match(await summary(page), /^Motion sensors: Not tested \(orientation 12 readings, motion 7 readings\)$/m);
    // Nothing more counted once the three seconds are over.
    await page.evaluate(() => {
      const e = new Event('deviceorientation');
      for (const [k, v] of Object.entries({ alpha: 0, beta: 1, gamma: 1 })) Object.defineProperty(e, k, { value: v });
      dispatchEvent(e);
    });
    assert.equal(await page.locator('[data-orientation]').getAttribute('data-orientation'), '12');
  },

  async 'German'({ page, open, assert, sees, shot }) {
    await page.addInitScript(() => {
      localStorage.setItem('fundus:prefs', JSON.stringify({ language: 'de' }));
      // A phone's pixel ratio and memory: written with the decimal comma.
      Object.defineProperty(window, 'devicePixelRatio', { get: () => 2.625, configurable: true });
      Object.defineProperty(Navigator.prototype, 'deviceMemory', { get: () => 0.5, configurable: true });
    });
    await open('/test-a-device');
    await sees('Tote und hängende Pixel');
    assert.equal(await page.locator('[data-done]').innerText(), '0 von 8 fertig');
    await page.locator('li[data-check="screen"] .verdict').getByRole('button', { name: 'Problem', exact: true }).click();
    await page.keyboard.type('Pixelfehler');
    await page.keyboard.press('Enter');
    const date = new Intl.DateTimeFormat('de-DE', { dateStyle: 'long', timeZone: 'Europe/Berlin' }).format(new Date());
    const text = await summary(page);
    assert.ok(text.startsWith(`Test eines gebrauchten Geräts, ${date}\n`), text.slice(0, 60));
    assert.match(text, /^Bildschirm: Problem – Pixelfehler$/m);
    assert.match(text, /^Pixeldichte: 2,63$/m);
    assert.match(text, /^Arbeitsspeicher: mindestens 0,5 GB$/m);
    await shot('de-390', 390);
  },

  async 'fits a phone'({ page, open, fitsPhone }) {
    await open('/test-a-device');
    await fitsPhone();
    await row(page, 'keys').click();
    await fitsPhone();
    await row(page, 'speakers').click();
    await fitsPhone();
    await row(page, 'cameras').click();
    await fitsPhone();
  },

  async 'a check marked is work: leaving asks first, before any it doesn’t'({ page, open, assert }) {
    await open('/test-a-device');
    await page.locator('header a.brand').click();
    await page.waitForURL((url) => url.pathname === '/');
    await page.goBack();
    await page.waitForSelector('main[data-ready]');
    await verdict(page, 'screen', 'OK');
    await page.locator('header a.brand').click();
    await page.locator('dialog.leave').waitFor({ state: 'visible', timeout: 3000 });
    await page.locator('dialog.leave').getByRole('button', { name: 'Stay', exact: true }).click();
    assert.equal(await statusOf(page, 'screen'), 'ok', 'the checklist is still there');
  },
};
