// F-305 Tuner & metronome. Chromium hears its fake microphone's beep: the tuner starts with the
// browser's processing off and shows a note, and the microphone stops with Stop, when the page hides
// and when the tool closes. WebKit has no microphone headless: it says so. The instruments' strings,
// A4, German names; the metronome's clicks read off the audio graph (their times on the audio clock,
// their pitch for the accent), subdivisions, Space and T, tap tempo; a phone.

/** Records what getUserMedia was asked and keeps the tracks it gave; records every click. */
const watch = (page) =>
  page.addInitScript(() => {
    window.__asked = [];
    window.__tracks = [];
    window.__clicks = [];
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
    if (!Ctx) return;
    const make = Ctx.prototype.createOscillator;
    Ctx.prototype.createOscillator = function () {
      const osc = make.call(this);
      const start = osc.start.bind(osc);
      osc.start = (when = 0) => {
        window.__clicks.push({ when, hz: osc.frequency.value });
        return start(when);
      };
      return osc;
    };
  });

const clicks = (page) => page.evaluate(() => window.__clicks);
/** The microphone's tracks still running. */
const live = (page) => page.evaluate(() => window.__tracks.filter((t) => t.readyState === 'live').length);
const near = (assert, value, expected, tolerance, what) => assert.ok(Math.abs(value - expected) <= tolerance, `${what}: ${value}, expected ${expected} ± ${tolerance}`);

export default {
  async 'a Bluetooth headset in a call runs the audio at 16 kHz: the beep still reads as a note'({ page, open, assert, engine }) {
    if (engine !== 'chromium') return;
    // As a headset in hands-free mode does: every AudioContext at 16 kHz (2026-12-07, a Mac's
    // default output in a call failed the test above).
    await page.addInitScript(() => {
      const Real = window.AudioContext;
      window.AudioContext = class extends Real {
        constructor(o = {}) {
          super({ ...o, sampleRate: 16000 });
        }
      };
    });
    await open('/tuner-and-metronome');
    await page.getByRole('button', { name: 'Listen', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('[data-note]')?.dataset.note, null, { timeout: 15_000 });
    const hz = Number(await page.locator('[data-note]').getAttribute('data-hz'));
    assert.ok(hz > 100 && hz < 2000, `${hz} Hz`);
    await page.getByRole('button', { name: 'Stop listening', exact: true }).click();
  },

  async 'the tuner hears the microphone and shows a note; Stop, a hidden page and leaving all stop it'({ page, open, assert, engine, sees, shot }) {
    await watch(page);
    await open('/tuner-and-metronome');
    await sees('The microphone stays off until you tap Listen');
    await page.getByRole('button', { name: 'Listen', exact: true }).click();
    if (engine !== 'chromium') {
      // No microphone in WebKit headless: it says so and stays off.
      await page.getByText(/No microphone here|The microphone wasn’t allowed/).waitFor();
      assert.equal(await page.getByRole('button', { name: 'Listen', exact: true }).getAttribute('aria-pressed'), 'false');
      return;
    }
    const asked = await page.evaluate(() => window.__asked[0]);
    assert.deepEqual(asked, { audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    // Chromium's fake microphone beeps (20 ms of 400 Hz every half second): a note shows.
    await page.waitForFunction(() => document.querySelector('[data-note]')?.dataset.note, null, { timeout: 15_000 });
    const note = await page.locator('[data-note]').getAttribute('data-note');
    const hz = Number(await page.locator('[data-note]').getAttribute('data-hz'));
    assert.match(note, /^[A-H](#|b|is|s)?\d$/);
    assert.ok(hz > 100 && hz < 2000, `${hz} Hz`);
    await shot('listening-1280', 1280);
    await shot('listening-390', 390);
    assert.equal(await live(page), 1, 'listening: one live track');
    // While it listens the screen stays on, or the note says why not.
    const lock = page.getByText(/The screen stays on while the tuner listens|can’t keep the screen on|didn’t let the screen stay on/);
    await lock.waitFor();
    await page.getByRole('button', { name: 'Stop listening', exact: true }).click();
    assert.equal(await live(page), 0, 'Stop ends the track');
    assert.equal(await lock.count(), 0, 'stopped: no note');
    // A hidden page stops it.
    await page.getByRole('button', { name: 'Listen', exact: true }).click();
    await page.getByRole('button', { name: 'Stop listening', exact: true }).waitFor();
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    assert.equal(await live(page), 0, 'hidden: ended');
    await sees('The microphone stopped while the page was hidden.');
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    });
    // Leaving the tool stops it.
    await page.getByRole('button', { name: 'Listen', exact: true }).click();
    await page.waitForFunction(() => window.__tracks.filter((t) => t.readyState === 'live').length === 1);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('.dial'));
    assert.equal(await live(page), 0, 'closed: ended');
  },

  async 'instruments, A4 from 415 to 466, and German names, all kept'({ page, open, choose, assert, sees, fill, shot }) {
    await open('/tuner-and-metronome');
    await choose('Instrument', 'Guitar');
    assert.deepEqual(await page.locator('.string').allInnerTexts(), ['E2', 'A2', 'D3', 'G3', 'B3', 'E4']);
    await choose('Names', 'C D E … H');
    assert.deepEqual(await page.locator('.string').allInnerTexts(), ['E2', 'A2', 'D3', 'G3', 'H3', 'E4']);
    await choose('Instrument', 'Bass');
    assert.deepEqual(await page.locator('.string').allInnerTexts(), ['E1', 'A1', 'D2', 'G2']);
    await choose('Instrument', 'Ukulele');
    assert.deepEqual(await page.locator('.string').allInnerTexts(), ['G4', 'C4', 'E4', 'A4']);
    await choose('Instrument', 'Violin');
    assert.deepEqual(await page.locator('.string').allInnerTexts(), ['G3', 'D4', 'A4', 'E5']);
    await page.getByRole('button', { name: 'Raise A4' }).click();
    await page.getByRole('button', { name: 'Raise A4' }).click();
    await sees('A4 = 442 Hz');
    await fill('A4 in hertz', '400');
    await sees('From 415 to 466 Hz.');
    await fill('A4 in hertz', '415');
    await sees('A4 = 415 Hz');
    assert.ok(await page.getByRole('button', { name: 'Lower A4' }).isDisabled(), 'no lower than 415');
    await shot('violin-1280', 1280);
    await page.reload();
    await page.waitForSelector('main[data-ready]');
    await sees('A4 = 415 Hz');
    assert.deepEqual(await page.locator('.string').allInnerTexts(), ['G3', 'D4', 'A4', 'E5']);
    assert.equal(await page.getByRole('radiogroup', { name: 'Names' }).getByRole('radio', { name: 'C D E … H' }).getAttribute('aria-checked'), 'true');
    await choose('Instrument', 'Chromatic');
    assert.equal(await page.locator('.string').count(), 0);
  },

  async 'the metronome clicks on the audio clock: 120 BPM, the accent on one, the beat lit'({ page, open, assert }) {
    await watch(page);
    await open('/tuner-and-metronome');
    await page.getByRole('button', { name: 'Start', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('[data-lit]')?.dataset.lit, null, { timeout: 5000 });
    await page.waitForTimeout(2300);
    await page.getByRole('button', { name: 'Stop', exact: true }).click();
    const c = await clicks(page);
    assert.ok(c.length >= 4, `${c.length} clicks`);
    for (let i = 1; i < c.length; i++) near(assert, c[i].when - c[i - 1].when, 0.5, 1e-6, `gap ${i}`);
    assert.deepEqual(
      c.slice(0, 5).map((x) => x.hz),
      [1760, 1320, 1320, 1320, 1760].slice(0, Math.min(5, c.length)),
      'the accent on one, every fourth',
    );
    const after = c.length;
    await page.waitForTimeout(400);
    assert.equal((await clicks(page)).length, after, 'no clicks after Stop');
    assert.equal(await page.locator('[data-lit]').getAttribute('data-lit'), '');
  },

  async 'subdivisions, three a bar without the accent, Space and T'({ page, open, choose, check, assert, fill, sees }) {
    await watch(page);
    await open('/tuner-and-metronome');
    await fill('Beats per minute', '60');
    await choose('Clicks a beat', '2');
    await page.getByRole('button', { name: 'Fewer beats a bar' }).click();
    await sees('3 a bar');
    await check('Accent on one', false);
    await page.locator('h1').click();
    await page.keyboard.press('Space');
    await page.getByRole('button', { name: 'Stop', exact: true }).waitFor();
    // While it plays the screen stays on, or the note says why not.
    const lock = page.getByText(/The screen stays on while the tuner listens|can’t keep the screen on|didn’t let the screen stay on/);
    await lock.waitFor();
    await page.waitForTimeout(1300);
    await page.keyboard.press('Space');
    await page.getByRole('button', { name: 'Start', exact: true }).waitFor();
    assert.equal(await lock.count(), 0, 'stopped: no note');
    assert.equal(await page.evaluate(() => scrollY), 0, 'the page didn’t scroll');
    const c = await clicks(page);
    assert.ok(c.length >= 3, `${c.length} clicks`);
    for (let i = 1; i < c.length; i++) near(assert, c[i].when - c[i - 1].when, 0.5, 1e-6, `half a beat at 60 BPM (${i})`);
    assert.ok(!c.some((x) => x.hz === 1760), 'no accent');
    assert.deepEqual(c.slice(0, 3).map((x) => x.hz), [1320, 990, 1320], 'beat, half, beat');
    // T taps four times, 400 ms apart: about 150 BPM.
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press('t');
      if (i < 3) await page.waitForTimeout(400);
    }
    const bpm = Number(await page.getByLabel('Beats per minute').inputValue());
    near(assert, bpm, 150, 8, 'tapped tempo');
    await sees('4 taps');
    // Kept for the next visit.
    await page.reload();
    await page.waitForSelector('main[data-ready]');
    assert.equal(await page.getByLabel('Beats per minute').inputValue(), String(bpm));
    await sees('3 a bar');
  },

  async 'the tap button and the tempo field, in range'({ page, open, assert, sees, fill }) {
    await open('/tuner-and-metronome');
    await fill('Beats per minute', '400');
    await sees('From 30 to 300 BPM.');
    await fill('Beats per minute', '72');
    await sees('Adagio');
    await page.getByRole('button', { name: 'Faster' }).click();
    assert.equal(await page.getByLabel('Beats per minute').inputValue(), '73');
    // Three taps 500 ms apart, sent with their time stamps (a click's own time counts, not when it
    // was handled): 120 BPM.
    await page.evaluate(() => {
      const button = [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Tap');
      const start = performance.now() - 1000;
      for (let i = 0; i < 3; i++) {
        const e = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
        Object.defineProperty(e, 'timeStamp', { value: start + i * 500 });
        button?.dispatchEvent(e);
      }
    });
    assert.equal(await page.getByLabel('Beats per minute').inputValue(), '120', 'tapped');
  },

  async 'a tempo handed over from Tap tempo sets the metronome, in view; nothing to lose on leaving'({ page, open, assert, sees, base }) {
    await page.setViewportSize({ width: 390, height: 844 });
    await open('/tap-tempo');
    // Nine taps 750 ms apart, sent with their time stamps: 80 BPM.
    await page.evaluate(() => {
      const pad = document.querySelector('.taptempo .pad');
      const start = performance.now() - 8 * 750;
      for (let i = 0; i < 9; i++) {
        const e = new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, pointerType: 'touch', isPrimary: true });
        Object.defineProperty(e, 'timeStamp', { value: start + i * 750 });
        pad.dispatchEvent(e);
      }
    });
    await page.getByRole('button', { name: 'Metronome at this tempo' }).click();
    await page.waitForSelector('main[data-ready][data-tool="tuner"]');
    await sees('From F-307 Tap tempo');
    assert.equal(await page.getByLabel('Beats per minute', { exact: true }).inputValue(), '80');
    await page.waitForTimeout(200);
    const head = await page.locator('#tu-metronome').boundingBox();
    assert.ok(head.y >= 0 && head.y < 844 * 0.6, `the metronome in view on a phone: its head at ${head.y}`);
    const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('fundus:tool:tuner') ?? '{}').bpm);
    assert.equal(kept, 80, 'kept, as a tempo set by hand is');
    // A tempo isn't work: back goes straight back, no "Leave …?".
    await page.goBack();
    await page.waitForURL(`${base}/tap-tempo`);
    await page.waitForTimeout(300);
    assert.equal(await page.locator('dialog[open]').count(), 0);
  },

  async 'German'({ page, open, sees }) {
    await page.addInitScript(() => localStorage.setItem('fundus:prefs', JSON.stringify({ language: 'de' })));
    await open('/tuner-and-metronome');
    await sees('Stimmgerät');
    await sees('Zuhören');
    await sees('Betonung auf der Eins');
  },

  async 'fits a phone'({ page, open, choose, fitsPhone, shot }) {
    await open('/tuner-and-metronome');
    await choose('Instrument', 'Guitar');
    // Twelve a bar, the most: the beat squares at their widest.
    for (let i = 0; i < 8; i++) await page.getByRole('button', { name: 'More beats a bar' }).click();
    await fitsPhone();
    await shot('phone', 390);
    await shot('desktop', 1280);
  },
};
