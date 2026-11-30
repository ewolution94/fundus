// F-306 Noise. Nothing plays before the tap; then the loop that plays is read back from the audio
// graph and measured with the tool's own code: its length, its two channels, its spectrum's slope,
// its loudness, its seam. Another sound crossfades in; the volume reaches the master gain and is
// kept; the sleep timer's fade and end sit on the audio clock; the Media Session names the sound;
// Stop and leaving the tool end it. German; a phone.

import { slope, spectrum } from '../../src/tools/noise/noise.ts';
import { loudnessOf } from '../../src/tools/loudness/loudness.ts';

/** Samples sent from the page as base64, back to floats. */
const floats = (b64) => new Float32Array(new Uint8Array(Buffer.from(b64, 'base64')).buffer);

/** Records every buffer source (its buffer kept for reading) and every automation of a gain. */
const watch = (page) =>
  page.addInitScript(() => {
    window.__sources = [];
    window.__auto = [];
    const Ctx = window.AudioContext;
    if (!Ctx) return;
    const make = Ctx.prototype.createBufferSource;
    Ctx.prototype.createBufferSource = function () {
      const src = make.call(this);
      const rec = { started: null, stopped: null, loop: null, duration: null, channels: null, buffer: null, ctx: this };
      window.__sources.push(rec);
      const start = src.start.bind(src);
      const stop = src.stop.bind(src);
      src.start = (when = 0, ...rest) => {
        Object.assign(rec, { started: when, loop: src.loop, duration: src.buffer?.duration, channels: src.buffer?.numberOfChannels, buffer: src.buffer });
        return start(when, ...rest);
      };
      src.stop = (when = 0) => {
        rec.stopped = when;
        return stop(when);
      };
      return src;
    };
    const P = AudioParam.prototype;
    for (const name of ['setValueAtTime', 'linearRampToValueAtTime', 'setValueCurveAtTime', 'cancelScheduledValues']) {
      const real = P[name];
      P[name] = function (...args) {
        window.__auto.push({ name, value: args[0] instanceof Float32Array ? null : args[0], time: args[0] instanceof Float32Array ? args[1] : args[name === 'cancelScheduledValues' ? 0 : 1], param: this });
        return real.apply(this, args);
      };
    }
  });

const near = (assert, value, expected, tolerance, what) => assert.ok(Math.abs(value - expected) <= tolerance, `${what}: ${value}, expected ${expected} ± ${tolerance}`);

/** The source at `index`: its samples read in the page, measured here with the tool's own modules
 *  (so the same test runs on Vite's server and the production build, which has no /src/). */
const measure = async (page, index) => {
  const r = await page.evaluate((i) => {
    const b64 = (f) => {
      const u = new Uint8Array(f.buffer, f.byteOffset, f.byteLength);
      let s = '';
      for (let k = 0; k < u.length; k += 0x8000) s += String.fromCharCode.apply(null, u.subarray(k, k + 0x8000));
      return btoa(s);
    };
    const rec = window.__sources[i];
    const b = rec.buffer;
    return { loop: rec.loop, duration: rec.duration, channels: rec.channels, rate: b.sampleRate, started: rec.started, stopped: rec.stopped, c0: b64(b.getChannelData(0)), c1: b64(b.getChannelData(1)) };
  }, index);
  const c = [floats(r.c0), floats(r.c1)];
  let steps = 0;
  for (let k = 1; k < c[0].length; k++) steps += Math.abs(c[0][k] - c[0][k - 1]);
  return {
    loop: r.loop,
    duration: r.duration,
    channels: r.channels,
    rate: r.rate,
    slope: slope(spectrum(c[0].subarray(0, r.rate * 10), r.rate)),
    lufs: loudnessOf(c, r.rate).integrated,
    seam: Math.abs(c[0][0] - c[0][c[0].length - 1]) / (steps / (c[0].length - 1)),
    started: r.started,
    stopped: r.stopped,
  };
};

/** The master gain's automation: the param of the first ramp, the soft start (a voice gets a ramp
 *  only when it stops). */
const master = (page) =>
  page.evaluate(() => {
    const param = window.__auto.find((a) => a.name === 'linearRampToValueAtTime')?.param;
    return window.__auto.filter((a) => a.param === param).map(({ name, value, time }) => ({ name, value, time }));
  });

const sources = (page) => page.evaluate(() => window.__sources.length);
const now = (page) => page.evaluate(() => window.__sources[0]?.ctx.currentTime ?? 0);

export default {
  async 'nothing plays before the tap; then pink noise loops: 30 s, stereo, −3 dB an octave, −18 LUFS, no seam'({ page, open, assert, sees, shot, engine }) {
    await watch(page);
    await open('/noise');
    await sees('Nothing plays until you tap Play.');
    await page.waitForTimeout(500);
    assert.equal(await sources(page), 0, 'no sound before the tap');
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await sees('Playing Pink noise.');
    const m = await measure(page, 0);
    assert.equal(m.loop, true);
    assert.equal(m.channels, 2);
    near(assert, m.duration, 30, 0.001, 'seconds');
    near(assert, m.slope, -3, 0.3, 'dB an octave');
    near(assert, m.lufs, -18, 0.2, 'LUFS');
    assert.ok(m.seam < 6, `seam ${m.seam} steps`);
    assert.equal(await page.locator('.chart').getAttribute('data-slope').then(Number).then((s) => Math.round(s)), -3);
    // The master gain rises softly to the volume: 60 % is 0.36.
    const auto = await master(page);
    const ramp = auto.filter((a) => a.name === 'linearRampToValueAtTime').at(-1);
    near(assert, ramp.value, 0.36, 1e-6, 'volume');
    // The lock screen and media keys see it.
    const ms = await page.evaluate(() => (navigator.mediaSession ? { title: navigator.mediaSession.metadata?.title, state: navigator.mediaSession.playbackState } : null));
    if (engine === 'chromium') assert.deepEqual(ms, { title: 'Pink noise', state: 'playing' });
    else if (ms) assert.equal(ms.title, 'Pink noise');
    await shot('playing-1280', 1280);
    await shot('playing-390', 390);
    await page.getByRole('button', { name: 'Stop', exact: true }).click();
    await sees('Nothing plays until you tap Play.');
    const after = await measure(page, 0);
    assert.ok(after.stopped !== null && after.stopped > after.started, 'stopped');
    if (engine === 'chromium') assert.equal(await page.evaluate(() => navigator.mediaSession.playbackState), 'paused');
  },

  async 'another sound crossfades in; brown falls 6 dB an octave, rain loops 40 s; the volume and the sound are kept'({ page, open, choose, assert, sees }) {
    await watch(page);
    await open('/noise');
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await sees('Playing Pink noise.');
    await choose('Sound', 'Brown');
    await sees('Playing Brown noise.');
    await page.waitForFunction(() => window.__sources.length === 2 && window.__sources[1].started !== null);
    const brown = await measure(page, 1);
    const pink = await measure(page, 0);
    near(assert, brown.slope, -6, 0.4, 'brown, dB an octave');
    near(assert, brown.lufs, -18, 0.3, 'brown, LUFS');
    near(assert, pink.stopped - brown.started, 1.2, 0.05, 'the old one ends as the crossfade does');
    const curves = await page.evaluate(() => window.__auto.filter((a) => a.name === 'setValueCurveAtTime').length);
    assert.ok(curves >= 2, 'one curve in, one out');
    await choose('Sound', 'Rain');
    await sees('Playing Rain.');
    await page.waitForFunction(() => window.__sources.length === 3 && window.__sources[2].started !== null, null, { timeout: 15_000 });
    const rain = await measure(page, 2);
    near(assert, rain.duration, 40, 0.001, 'rain seconds');
    near(assert, rain.lufs, -18, 0.3, 'rain, LUFS');
    // The volume reaches the master gain, squared.
    await page.getByLabel('Volume').fill('25');
    await page.locator('[data-volume="25"]').waitFor();
    const ramp = (await master(page)).filter((a) => a.name === 'linearRampToValueAtTime').at(-1);
    near(assert, ramp.value, 0.0625, 1e-6, 'volume 25 %');
    await page.reload();
    await page.waitForSelector('main[data-ready]');
    await page.locator('[data-volume="25"]').waitFor();
    assert.equal(await page.getByRole('radiogroup', { name: 'Sound' }).getByRole('radio', { name: 'Rain' }).getAttribute('aria-checked'), 'true');
    await sees('Drops near and far');
  },

  async 'the sleep timer: the last 30 seconds fade out and the end is on the audio clock; changed or off while it plays'({ page, open, choose, assert, sees, shot }) {
    await watch(page);
    await open('/noise');
    await choose('Sleep timer', '15');
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await sees('Stops in');
    const left = Number(await page.locator('[data-left]').getAttribute('data-left'));
    assert.ok(left >= 895 && left <= 900, `${left} s left`);
    assert.match(await page.locator('[data-left]').innerText(), /^1[45]:\d\d$/);
    const start = (await measure(page, 0)).started;
    let auto = await master(page);
    const zero = auto.filter((a) => a.name === 'linearRampToValueAtTime' && a.value === 0).at(-1);
    near(assert, zero.time - start, 900, 1, 'the end');
    const hold = auto.filter((a) => a.name === 'setValueAtTime' && Math.abs(a.time - (zero.time - 30)) < 0.01);
    assert.equal(hold.length, 1, 'the fade starts 30 s before');
    near(assert, hold[0].value, 0.36, 1e-6, 'at the volume');
    await shot('timer-390', 390);
    // Half an hour instead: the end moves.
    await choose('Sleep timer', '30');
    const t = await now(page);
    auto = await master(page);
    const later = auto.filter((a) => a.name === 'linearRampToValueAtTime' && a.value === 0).at(-1);
    near(assert, later.time - t, 1800, 1, 'the new end');
    // Off: no fade to silence after the last cancel.
    await choose('Sleep timer', 'Off');
    auto = await master(page);
    const cancel = auto.findLastIndex((a) => a.name === 'cancelScheduledValues');
    assert.ok(!auto.slice(cancel).some((a) => a.name === 'linearRampToValueAtTime' && a.value === 0), 'no fade');
    assert.equal(await page.locator('[data-left]').count(), 0);
    await sees('Playing Pink noise.');
  },

  async 'leaving the tool stops the sound and clears the lock screen'({ page, open, assert, sees, engine }) {
    await watch(page);
    await open('/noise');
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await sees('Playing Pink noise.');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('.chart'));
    const rec = await page.evaluate(() => ({ stopped: window.__sources[0].stopped }));
    assert.ok(rec.stopped !== null, 'stopped');
    if (engine === 'chromium') assert.equal(await page.evaluate(() => navigator.mediaSession.metadata), null);
  },

  async 'Space plays and stops, from the page or the volume slider; a held key toggles once'({ page, open, assert, sees }) {
    await open('/noise');
    await page.locator('h1').click();
    await page.keyboard.press('Space');
    await sees('Playing Pink noise.');
    await page.getByRole('button', { name: 'Stop', exact: true }).waitFor();
    await page.keyboard.press('Space');
    await sees('Nothing plays until you tap Play.');
    // The slider has no use for Space: it plays from there too, and the page doesn't scroll.
    await page.getByRole('slider', { name: 'Volume' }).focus();
    await page.keyboard.down('Space');
    // Held down, the key repeats: those don't toggle again.
    await page.evaluate(() => {
      for (let i = 0; i < 3; i++) document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', repeat: true, bubbles: true, cancelable: true }));
    });
    await page.keyboard.up('Space');
    await sees('Playing Pink noise.');
    await page.waitForTimeout(300);
    await sees('Playing Pink noise.');
    await page.keyboard.press('Space');
    await page.getByRole('button', { name: 'Play', exact: true }).waitFor();
    assert.equal(await page.evaluate(() => scrollY), 0, 'the page didn’t scroll');
  },

  async 'German'({ page, open, sees }) {
    await page.addInitScript(() => localStorage.setItem('fundus:prefs', JSON.stringify({ language: 'de' })));
    await open('/noise');
    await sees('Rosa Rauschen');
    await sees('Abspielen');
    await sees('Einschlaf-Timer');
    await sees('−3,0 dB pro Oktave');
  },

  async 'fits a phone'({ page, open, choose, fitsPhone, shot }) {
    await open('/noise');
    await choose('Sound', 'Rain');
    await fitsPhone();
    await shot('phone', 390);
    await shot('desktop', 1280);
  },
};
