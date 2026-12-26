// F-204 Slow motion, with the Video shelf's samples (tests/fixtures/make-video.mjs): video-60.mp4
// (6 s, 640 × 360, 60 fps, H.264 + AAC, a 500 Hz tone), video-240.mov (3 s, 240 fps),
// video-hd.mp4 (10 s, 25 fps), video-vp9.webm
// (6 s, VP9 + Opus, 25 fps), video-silent.mp4 (5 s, 30 fps, no sound). Every saved file is read back
// with Mediabunny in Node (probe() from trim's tests): its container and codecs, how long it runs and
// every frame's time, so slow motion really kept each frame and really showed it for longer.

import { probe, near, dropLong, german, LONG } from './trim.e2e.mjs';

/**
 * The note a saved file sounds, in hertz: half a second of its sound decoded in the browser and its
 * zero crossings counted (the samples' sound is one sine, so that's its pitch). Slowed with the
 * picture, 500 Hz has to come back as 250.
 */
async function toneOf(page, bytes, at = 1) {
  const b64 = Buffer.from(bytes).toString('base64');
  return page.evaluate(async ([text, from]) => {
    const raw = atob(text);
    const data = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) data[i] = raw.charCodeAt(i);
    const buf = await new OfflineAudioContext(1, 1, 48_000).decodeAudioData(data.buffer);
    const ch = buf.getChannelData(0);
    const start = Math.floor(from * buf.sampleRate);
    const end = Math.min(ch.length, start + buf.sampleRate / 2);
    let crossings = 0;
    for (let i = start + 1; i < end; i++) if (ch[i - 1] < 0 && ch[i] >= 0) crossings++;
    return (crossings * buf.sampleRate) / (end - start - 1);
  }, [b64, at]);
}

/** A speed, by how many times slower. */
const speed = (page, k) => page.getByRole('radio', { name: new RegExp(`^${k}×`) });
const player = (page, what) => page.locator('main video').evaluate((v, key) => v[key], what);

export default {
  async 'a 60 fps video opens at half speed, playing: nothing to set, every frame twice as long'({ open, drop, page, save, assert, sees, shot }) {
    await open('/slow-motion');
    await sees('Your video opens at the slowest speed that still looks smooth.');
    await drop('video-60.mp4');
    await sees('With 60 fps, 2× is the slowest that still looks smooth.');
    assert.equal(await speed(page, 2).getAttribute('aria-checked'), 'true');
    assert.match(await speed(page, 2).innerText(), /smooth/);
    assert.match(await speed(page, 4).innerText(), /stutters/);
    // The preview runs as slowly as the file will.
    await page.waitForFunction(() => document.querySelector('main video')?.playbackRate === 0.5);
    assert.equal(await player(page, 'preservesPitch'), false, 'deeper, as the file sounds');
    await sees('12.0 s');
    const out = await save({ timeout: 120_000 });
    assert.equal(out.name, 'video-60-slow-2x.mp4');
    const p = await probe(out.bytes);
    assert.equal(p.format, 'MP4');
    assert.equal(p.video.codec, 'avc');
    assert.equal(p.audio.codec, 'aac');
    near(assert, p.video.frames, 360, 2, 'frames: not one lost');
    near(assert, p.video.duration, 12, 0.2, 'seconds');
    p.video.times.forEach((t, i) => near(assert, t, i / 30, 0.004, `frame ${i} at`));
    // The sound with it: as long, and an octave deeper from the start to the end.
    near(assert, p.audio.duration, 12, 0.3, 'the sound, in seconds');
    near(assert, await toneOf(page, out.bytes, 1), 250, 8, 'the sound’s note in hertz');
    near(assert, await toneOf(page, out.bytes, 10), 250, 8, 'the sound’s note at the end');
    await shot('half', 1280);
    await shot('half-phone', 390);
  },

  async 'a 240 fps video, as slow motion is filmed: 8× is smooth, and 2× is brought to 60 fps'({ open, drop, page, save, assert, sees }) {
    await open('/slow-motion');
    await drop('video-240.mov');
    await sees('24.0 s');
    assert.equal(await speed(page, 8).getAttribute('aria-checked'), 'true');
    assert.equal(await page.getByText('stutters', { exact: true }).count(), 0, 'all three are smooth');
    const eight = await probe((await save({ timeout: 120_000 })).bytes);
    near(assert, eight.video.frames, 720, 3, 'frames: not one lost');
    near(assert, eight.video.duration, 24, 0.2, 'seconds');
    await speed(page, 2).click();
    await sees('6.0 s');
    const two = await probe((await save({ timeout: 120_000 })).bytes);
    near(assert, two.video.frames, 360, 3, 'frames, at 60 a second');
    near(assert, two.video.duration, 6, 0.1, 'seconds');
  },

  async 'slower than smooth is said, seen at once, and made all the same'({ open, drop, page, save, assert, sees }) {
    await open('/slow-motion');
    await drop('video-hd.mp4');
    await sees('This video has 25 fps, too few pictures for smooth slow motion.');
    assert.equal(await speed(page, 2).getAttribute('aria-checked'), 'true');
    // The arrows move the choice; the preview follows.
    await speed(page, 2).focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await speed(page, 4).getAttribute('aria-checked'), 'true');
    await page.waitForFunction(() => document.querySelector('main video')?.playbackRate === 0.25);
    await page.keyboard.press('ArrowLeft');
    await sees('20.0 s');
    const out = await save({ timeout: 120_000 });
    const p = await probe(out.bytes);
    near(assert, p.video.frames, 250, 2, 'frames: not one lost');
    near(assert, p.video.duration, 20, 0.2, 'seconds');
  },

  async 'just one moment: slower between the edges, as filmed before and after'({ open, drop, page, save, assert, choose, sees, shot }) {
    await open('/slow-motion');
    await drop('video-60.mp4');
    assert.equal(await page.getByRole('slider', { name: 'Slow from' }).count(), 0, 'no edges for the whole video');
    await choose('Slow down', 'Just one moment');
    await speed(page, 4).click();
    // The middle two seconds are offered: 2 + 2 × 4 + 2.
    await sees('12.0 s');
    const from = page.getByRole('slider', { name: 'Slow from' });
    const until = page.getByRole('slider', { name: 'Slow until' });
    assert.deepEqual([await from.getAttribute('aria-valuenow'), await until.getAttribute('aria-valuenow')], ['2', '4']);
    // The end a second earlier: 2 + 1 × 4 + 3.
    await until.focus();
    await page.keyboard.press('Shift+ArrowLeft');
    await sees('9.0 s');
    const out = await save({ timeout: 120_000 });
    assert.equal(out.name, 'video-60-slow-4x.mp4');
    const p = await probe(out.bytes);
    near(assert, p.video.frames, 360, 2, 'frames: not one lost');
    near(assert, p.video.duration, 9, 0.15, 'seconds');
    const within = (a, b) => p.video.times.filter((t) => t >= a - 0.004 && t < b - 0.004).length;
    near(assert, within(0, 2), 120, 2, 'frames before the moment');
    near(assert, within(2, 6), 60, 2, 'frames in it, over four seconds');
    near(assert, within(6, 9), 180, 2, 'frames after it');
    // The sound: its own note, two octaves deeper in the moment, and its own again.
    near(assert, p.audio.duration, 9, 0.2, 'the sound, in seconds');
    near(assert, await toneOf(page, out.bytes, 1), 500, 10, 'before');
    near(assert, await toneOf(page, out.bytes, 3.5), 125, 8, 'in the moment');
    near(assert, await toneOf(page, out.bytes, 7.5), 500, 10, 'after');
    await shot('moment', 1280);
    await shot('moment-phone', 390);
  },

  async 'the preview changes speed at the moment’s edges, and goes round it'({ open, drop, page, choose, sees }) {
    await open('/slow-motion');
    await drop('video-60.mp4');
    await choose('Slow down', 'Just one moment');
    await page.waitForFunction(() => {
      const v = document.querySelector('main video');
      return !v.paused && v.playbackRate === 1 && v.currentTime < 2.1;
    });
    await sees('Normal speed');
    await page.waitForFunction(() => {
      const v = document.querySelector('main video');
      return v.playbackRate === 0.5 && v.currentTime > 2 && v.currentTime < 4;
    });
    await sees('2× slower');
    // From a second after it, back to a second before it.
    await page.waitForFunction(() => document.querySelector('main video').currentTime > 4.2, null, { timeout: 20_000 });
    await page.waitForFunction(() => document.querySelector('main video').currentTime < 1.9, null, { timeout: 20_000 });
  },

  async 'an edge is dragged with the finger’s frame shown, then it plays on'({ open, drop, page, choose, assert }) {
    await open('/slow-motion');
    await drop('video-60.mp4');
    await choose('Slow down', 'Just one moment');
    const from = page.getByRole('slider', { name: 'Slow from' });
    await from.scrollIntoViewIfNeeded();
    const box = await from.boundingBox();
    const strip = await page.locator('.film').boundingBox();
    // The edge's line, 9 px in from its right side.
    const x = box.x + 30;
    const y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - strip.width / 6, y, { steps: 6 });
    assert.equal(await player(page, 'paused'), true, 'still while it’s dragged');
    near(assert, Number(await from.getAttribute('aria-valuenow')), 1, 0.1, 'the start, in seconds');
    await page.waitForFunction(() => Math.abs(document.querySelector('main video').currentTime - 1) < 0.15);
    await page.mouse.up();
    await page.waitForFunction(() => !document.querySelector('main video').paused);
  },

  async 'it starts without its sound; a button turns it on, Space pauses'({ open, drop, page, assert, choose }) {
    await open('/slow-motion');
    await drop('video-60.mp4');
    await page.waitForFunction(() => document.querySelector('main video')?.paused === false);
    assert.equal(await player(page, 'muted'), true);
    await page.getByRole('button', { name: 'Turn the preview’s sound on' }).click();
    assert.equal(await player(page, 'muted'), false);
    await page.getByRole('button', { name: 'Turn the preview’s sound off' }).evaluate((b) => b.blur());
    await page.keyboard.press('Space');
    await page.waitForFunction(() => document.querySelector('main video').paused);
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await page.waitForFunction(() => !document.querySelector('main video').paused);
    // Without sound in the file, none in the preview, and no button for it.
    await choose('Sound', 'Off');
    assert.equal(await player(page, 'muted'), true);
    assert.equal(await page.getByRole('button', { name: /preview’s sound/ }).count(), 0);
  },

  async 'where less motion is asked for, it waits for Play'({ open, drop, page, assert }) {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open('/slow-motion');
    await drop('video-60.mp4');
    await page.waitForFunction(() => document.querySelector('main video')?.readyState >= 3);
    await page.waitForTimeout(300);
    assert.equal(await player(page, 'paused'), true);
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await page.waitForFunction(() => !document.querySelector('main video').paused);
    assert.equal(await player(page, 'muted'), false, 'a tap brings the sound with it');
  },

  async 'a WebM stays a WebM, with its own codecs'({ open, drop, save, assert, sees }) {
    await open('/slow-motion');
    await drop('video-vp9.webm');
    await sees('12.0 s');
    const out = await save({ timeout: 90_000 });
    assert.equal(out.name, 'video-vp9-slow-2x.webm');
    const p = await probe(out.bytes);
    assert.equal(p.format, 'WebM');
    assert.equal(p.video.codec, 'vp9');
    assert.equal(p.audio.codec, 'opus');
    near(assert, p.video.duration, 12, 0.2, 'seconds');
  },

  async 'a video without sound says so; the sound can be left out'({ open, drop, page, save, assert, choose, sees }) {
    await open('/slow-motion');
    await drop('video-silent.mp4');
    await sees('This video has no sound.');
    assert.equal(await page.getByRole('radiogroup', { name: 'Sound' }).count(), 0);
    let p = await probe((await save({ timeout: 90_000 })).bytes);
    assert.equal(p.audio, null, 'no sound track');
    near(assert, p.video.duration, 10, 0.15, 'seconds');
    await open('/slow-motion');
    await drop('video-60.mp4');
    await choose('Sound', 'Off');
    p = await probe((await save({ timeout: 90_000 })).bytes);
    assert.equal(p.audio, null, 'left out');
  },

  async 'each video picks its own speed again'({ open, drop, page, assert, sees }) {
    await open('/slow-motion');
    // Tapped before a video is in: meant for that one.
    await speed(page, 8).click();
    await drop('video-60.mp4');
    await sees('With 60 fps this stutters a little. 2× is smooth.');
    assert.equal(await speed(page, 8).getAttribute('aria-checked'), 'true');
    await drop('video-hd.mp4');
    await sees('too few pictures for smooth slow motion');
    assert.equal(await speed(page, 2).getAttribute('aria-checked'), 'true');
  },

  async 'Cancel stops it; Slow it down starts again, and another speed starts by itself'({ open, drop, page, save, assert, sees }) {
    await open('/slow-motion');
    await drop('video-big.mov');
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await sees('Stopped.');
    await page.waitForTimeout(500);
    assert.equal(await page.getByText(/Slowing down…/).count(), 0, 'nothing goes on after Cancel');
    await speed(page, 4).click();
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await sees('Stopped.');
    await speed(page, 2).click();
    await sees('Slowing down…');
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await page.getByRole('button', { name: 'Slow it down', exact: true }).click();
    const p = await probe((await save({ timeout: 240_000 })).bytes);
    near(assert, p.video.duration, 48, 0.3, 'seconds');
  },

  async 'its old address still opens it'({ open, page, sees, assert }) {
    await open('/change-the-frame-rate');
    await sees('Slow motion');
    assert.equal(new URL(page.url()).pathname, '/slow-motion');
  },

  async 'a 60 fps video dropped on the home is suggested here'({ open, drop, page, sees }) {
    await open('/');
    await drop('video-60.mp4');
    await page.getByRole('link', { name: '60 fps: play it in slow motion' }).first().click();
    await page.waitForSelector('main[data-ready]');
    await sees('With 60 fps, 2× is the slowest');
  },

  async 'an upright phone video stays upright, and fits a phone'({ open, drop, page, save, assert, fitsPhone, shot }) {
    await open('/slow-motion');
    await drop('video-portrait.mov');
    await fitsPhone();
    await shot('portrait-phone', 390);
    const p = await probe((await save({ timeout: 90_000 })).bytes);
    assert.ok(p.video.height > p.video.width, `${p.video.width} × ${p.video.height}`);
    near(assert, p.video.duration, 8, 0.15, 'seconds');
  },

  async 'fits a phone, with a long German file name and in German'({ open, page, fitsPhone, bytes, save, assert, choose, sees, shot }) {
    await open('/slow-motion');
    await dropLong(page, bytes, 'video-60.mp4', LONG);
    await fitsPhone();
    const out = await save({ timeout: 90_000 });
    // WebKit hands the name over decomposed (an umlaut as u and a combining mark), as macOS keeps it.
    assert.equal(out.name.normalize('NFC'), LONG.replace('.mp4', '-slow-2x.mp4'));
    await fitsPhone();
    await german(page);
    await open('/slow-motion');
    await dropLong(page, bytes, 'video-60.mp4', LONG);
    await choose('Verlangsamen', 'Nur ein Moment');
    await sees('Mit 60 fps ist 2× das Langsamste, das noch flüssig aussieht.');
    await fitsPhone();
    await shot('long-phone-de', 390);
  },
};
