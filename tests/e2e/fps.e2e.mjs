// F-204 Change the frame rate, with the Video shelf's samples (tests/fixtures/make-video.mjs):
// video-60.mp4 (6 s, 640 × 360, 60 fps, H.264 + AAC stereo), video-hd.mp4 (10 s, 25 fps),
// video-vp9.webm (6 s, VP9 + Opus, 25 fps) and video-silent.mp4 (5 s, 30 fps, no sound). Every
// saved file is read back with Mediabunny in Node (probe() from trim's tests): its container and
// codecs, how long it runs, and every frame's time — so a rate that keeps the length really did
// drop frames, and one that keeps every frame really kept them all.

import { probe, near, dropLong, german, LONG } from './trim.e2e.mjs';

/** The frames a second a saved file really has: its frames over the time they're spread across. */
const rateOf = (p) => (p.video.frames - 1) / (p.video.last - p.video.first);

/**
 * The note a saved file sounds, in hertz: a second of its sound decoded in the browser and its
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
    const end = Math.min(ch.length, start + buf.sampleRate);
    let crossings = 0;
    for (let i = start + 1; i < end; i++) if (ch[i - 1] < 0 && ch[i] >= 0) crossings++;
    return (crossings * buf.sampleRate) / (end - start - 1);
  }, [b64, at]);
}

export default {
  async '60 fps down to 30, as long as it was: every other frame goes, the sound stays'({ open, drop, page, save, assert, choose, sees, shot }) {
    await open('/change-the-frame-rate');
    await drop('video-60.mp4');
    await sees('60 fps');
    await choose('Frames a second', '30');
    await sees('60 → 30 fps');
    const out = await save({ timeout: 90_000 });
    assert.equal(out.name, 'video-60-30fps.mp4');
    const p = await probe(out.bytes);
    assert.equal(p.format, 'MP4');
    assert.equal(p.video.codec, 'avc');
    assert.equal(p.audio.codec, 'aac');
    near(assert, p.video.frames, 180, 2, 'frames');
    near(assert, p.video.duration, 6, 0.1, 'seconds');
    near(assert, rateOf(p), 30, 0.3, 'frames a second');
    near(assert, p.audio.duration, 6, 0.2, 'the sound, in seconds');
    near(assert, await toneOf(page, out.bytes), 500, 8, 'the sound’s note in hertz: untouched');
    // Every frame sits on the new rate's grid.
    p.video.times.forEach((t, i) => near(assert, t, i / 30, 0.004, `frame ${i} at`));
    // The result plays beside the original.
    const before = await page.locator('video').getAttribute('src');
    await choose('Show', 'New rate');
    await page.waitForFunction((src) => document.querySelector('video')?.getAttribute('src') !== src, before);
    await shot('sixty-to-thirty', 1280);
    await shot('sixty-to-thirty-phone', 390);
  },

  async 'keeping every frame, 60 fps at 30 is slow motion: none lost, twice as long, the sound with it'({ open, drop, page, save, assert, choose, sees }) {
    await open('/change-the-frame-rate');
    await drop('video-60.mp4');
    await choose('What stays', 'Every frame');
    await choose('Frames a second', '30');
    await sees('No frame is lost, so the clip runs 2 × as long: slow motion.');
    await sees('The sound is slowed with the picture: as long, and deeper.');
    const out = await save({ timeout: 120_000 });
    assert.equal(out.name, 'video-60-30fps.mp4');
    const p = await probe(out.bytes);
    near(assert, p.video.frames, 360, 2, 'frames: not one lost');
    near(assert, p.video.duration, 12, 0.2, 'seconds');
    near(assert, rateOf(p), 30, 0.3, 'frames a second');
    // The sound was stretched with the picture, not left behind at its old length.
    assert.equal(p.audio.codec, 'aac');
    near(assert, p.audio.duration, 12, 0.3, 'the sound, in seconds');
    // A tape played at half speed: the 500 Hz tone comes back as 250, all the way through.
    near(assert, await toneOf(page, out.bytes, 1), 250, 8, 'the sound’s note in hertz');
    near(assert, await toneOf(page, out.bytes, 10), 250, 8, 'the sound’s note at the end');
  },

  async 'keeping every frame, up is a hurry, not an invention: 25 fps at 50 runs in half the time'({ open, drop, page, save, assert, choose, sees }) {
    await open('/change-the-frame-rate');
    await drop('video-hd.mp4');
    await sees('25 fps');
    // Up with the length would have to invent frames, so it isn't offered.
    const up = page.getByRole('radiogroup', { name: 'Frames a second' }).getByRole('radio', { name: '50', exact: true });
    assert.equal(await up.isDisabled(), true, '50 fps with the length kept');
    assert.equal(await up.getAttribute('title'), 'Up would have to invent frames: keep every frame instead.');
    await choose('What stays', 'Every frame');
    assert.equal(await up.isDisabled(), false, '50 fps keeping every frame');
    await choose('Frames a second', '50');
    await sees('25 → 50 fps');
    const out = await save({ timeout: 90_000 });
    assert.equal(out.name, 'video-hd-50fps.mp4');
    const p = await probe(out.bytes);
    near(assert, p.video.frames, 250, 2, 'frames: not one lost');
    near(assert, p.video.duration, 5, 0.1, 'seconds');
    near(assert, rateOf(p), 50, 0.5, 'frames a second');
  },

  async 'Half reads off the video’s own rate: 25 fps halved is 12.5, and says so in its name'({ open, drop, save, assert, choose }) {
    await open('/change-the-frame-rate');
    await drop('video-hd.mp4');
    await choose('Frames a second', 'Half (12.5)');
    const out = await save({ timeout: 90_000 });
    assert.equal(out.name, 'video-hd-12-5fps.mp4');
    const p = await probe(out.bytes);
    near(assert, p.video.frames, 125, 2, 'frames');
    near(assert, p.video.duration, 10, 0.15, 'seconds');
    near(assert, rateOf(p), 12.5, 0.2, 'frames a second');
  },

  async 'a WebM stays a WebM, with its own codecs'({ open, drop, save, assert, choose, sees }) {
    await open('/change-the-frame-rate');
    await drop('video-vp9.webm');
    await sees('25 fps');
    await choose('Frames a second', '24');
    const out = await save({ timeout: 90_000 });
    assert.equal(out.name, 'video-vp9-24fps.webm');
    const p = await probe(out.bytes);
    assert.equal(p.format, 'WebM');
    assert.equal(p.video.codec, 'vp9');
    assert.equal(p.audio.codec, 'opus');
    near(assert, p.video.duration, 6, 0.15, 'seconds');
    near(assert, rateOf(p), 24, 0.3, 'frames a second');
  },

  async 'a video without sound says so, and the sound switch is nowhere'({ open, drop, page, save, assert, choose, sees }) {
    await open('/change-the-frame-rate');
    await drop('video-silent.mp4');
    await sees('This video has no sound.');
    assert.equal(await page.getByRole('switch', { name: 'Leave out the sound' }).count(), 0);
    await choose('Frames a second', '24');
    const out = await save({ timeout: 90_000 });
    const p = await probe(out.bytes);
    assert.equal(p.audio, null, 'no sound track');
    near(assert, rateOf(p), 24, 0.3, 'frames a second');
  },

  async 'the sound can be left out'({ open, drop, save, assert, check, choose }) {
    await open('/change-the-frame-rate');
    await drop('video-60.mp4');
    await choose('Frames a second', '24');
    await check('Leave out the sound', true);
    const out = await save({ timeout: 90_000 });
    const p = await probe(out.bytes);
    assert.equal(p.audio, null, 'no sound track');
    near(assert, rateOf(p), 24, 0.3, 'frames a second');
  },

  async 'Cancel stops it; Change it starts again, and a changed rate starts it by itself'({ open, drop, page, save, assert, sees, choose }) {
    await open('/change-the-frame-rate');
    await drop('video-big.mov');
    await choose('Frames a second', '24');
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await sees('Stopped.');
    await page.waitForTimeout(500);
    assert.equal(await page.getByText(/Changing the rate…/).count(), 0, 'nothing goes on after Cancel');
    // Another rate is another job: it starts by itself.
    await choose('Frames a second', '25');
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await sees('Stopped.');
    await page.getByRole('button', { name: 'Change it', exact: true }).click();
    const out = await save({ timeout: 240_000 });
    const p = await probe(out.bytes);
    near(assert, rateOf(p), 25, 0.3, 'frames a second');
  },

  async 'a 60 fps video dropped on the home is suggested here'({ open, drop, page, sees }) {
    await open('/');
    await drop('video-60.mp4');
    await page.getByRole('link', { name: '60 fps: make it 30' }).first().click();
    await page.waitForSelector('main[data-ready]');
    await sees('60 → 30 fps');
  },

  async 'fits a phone, with a long German file name and in German'({ open, page, fitsPhone, bytes, save, assert, choose, sees, shot }) {
    await open('/change-the-frame-rate');
    await dropLong(page, bytes, 'video-60.mp4', LONG);
    await choose('Frames a second', '30');
    await fitsPhone();
    const out = await save({ timeout: 90_000 });
    // WebKit hands the name over decomposed (an umlaut as u and a combining mark), as macOS keeps it.
    assert.equal(out.name.normalize('NFC'), LONG.replace('.mp4', '-30fps.mp4'));
    await fitsPhone();
    await shot('long-phone', 390);
    await german(page);
    await open('/change-the-frame-rate');
    await dropLong(page, bytes, 'video-60.mp4', LONG);
    await choose('Was bleibt', 'Jedes Bild');
    await choose('Bilder pro Sekunde', '24');
    await sees('Der Ton wird mit dem Bild langsamer: genauso lang, und tiefer.');
    await fitsPhone();
    await shot('long-phone-de', 390);
  },
};
