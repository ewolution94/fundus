// F-202 Shrink a video, with the Video shelf's samples (tests/fixtures/make-video.mjs). They're
// small (under 5 MB), so the tests name their own targets of a megabyte or two. Every saved file is
// read back with Mediabunny in Node (probe() from trim's tests): an MP4 with H.264 and AAC, the
// size it was made at, as long as the original, and under the target.

import { probe, near, dropLong, german, LONG } from './trim.e2e.mjs';

/** Picks Own and types a target in MB. */
async function target(page, mb) {
  await page.getByRole('radiogroup', { name: 'Target' }).getByRole('radio', { name: 'Own', exact: true }).click();
  await page.getByLabel('Your own target in MB').fill(mb);
}

export default {
  async 'under 1 MB: 480p at the bitrate that leaves, H.264 and AAC, the whole length'({ open, drop, page, save, assert, sees, shot }) {
    await open('/shrink-a-video');
    await drop('video-hd.mp4');
    await target(page, '1');
    await sees('Auto picks 480p');
    const out = await save({ timeout: 60_000 });
    assert.equal(out.name, 'video-hd-small.mp4');
    assert.ok(out.bytes.length <= 1e6, `${out.bytes.length} bytes, over 1 MB`);
    const p = await probe(out.bytes);
    assert.equal(p.format, 'MP4');
    assert.equal(p.video.codec, 'avc');
    assert.deepEqual([p.video.width, p.video.height], [854, 480]);
    assert.equal(p.audio.codec, 'aac');
    near(assert, p.video.duration, 10, 0.1, 'seconds');
    await shot('one-mb', 1280);
    await shot('one-mb-phone', 390);
  },

  async 'without the sound: all of the target for the picture; the result shown beside the original'({ open, drop, page, save, assert, check, choose }) {
    await open('/shrink-a-video');
    await drop('video-hd.mp4');
    await target(page, '0.6');
    await check('Leave out the sound', true);
    const out = await save({ timeout: 60_000 });
    assert.ok(out.bytes.length <= 0.6e6, `${out.bytes.length} bytes, over 0.6 MB`);
    const p = await probe(out.bytes);
    assert.equal(p.audio, null, 'no sound track');
    near(assert, p.video.duration, 10, 0.1, 'seconds');
    const before = await page.locator('video').getAttribute('src');
    await choose('Show', 'Shrunk');
    await page.waitForFunction((src) => document.querySelector('video')?.getAttribute('src') !== src, before);
  },

  async 'an upright phone video: 480p is 480 wide, and it stays upright'({ open, drop, page, save, assert, shot }) {
    await open('/shrink-a-video');
    await drop('video-portrait.mov');
    await target(page, '0.5');
    const out = await save({ timeout: 60_000 });
    assert.equal(out.name, 'video-portrait-small.mp4');
    assert.ok(out.bytes.length <= 0.5e6, `${out.bytes.length} bytes`);
    const p = await probe(out.bytes);
    assert.deepEqual([p.video.width, p.video.height], [480, 854]);
    assert.equal(p.audio.codec, 'aac');
    near(assert, p.video.duration, 4, 0.1, 'seconds');
    await shot('portrait', 1280);
    await shot('portrait-phone', 390);
  },

  async 'a WebM comes out as an MP4 with H.264 and AAC, never bigger than its own size'({ open, drop, page, save, assert, sees }) {
    await open('/shrink-a-video');
    await drop('video-vp9.webm');
    await sees('640 × 360');
    await target(page, '0.4');
    const out = await save({ timeout: 60_000 });
    assert.equal(out.name, 'video-vp9-small.mp4');
    assert.ok(out.bytes.length <= 0.4e6, `${out.bytes.length} bytes`);
    const p = await probe(out.bytes);
    assert.equal(p.format, 'MP4');
    assert.equal(p.video.codec, 'avc');
    assert.deepEqual([p.video.width, p.video.height], [640, 360], 'not made bigger');
    assert.equal(p.audio.codec, 'aac');
  },

  async 'fewer frames alone: 60 fps to 30 at its own size, as long as it was, though it’s small enough'({ open, drop, page, save, assert, choose, sees, shot }) {
    await open('/shrink-a-video');
    await drop('video-60.mp4');
    const rate = page.getByRole('radiogroup', { name: 'Frames a second' });
    await sees('640 × 360');
    assert.equal(await rate.getByRole('radio', { name: '60', exact: true }).isDisabled(), true, 'what it has already');
    await choose('Frames a second', '30');
    await sees('60 → 30 fps. It stays as long as it is.');
    const out = await save({ timeout: 60_000 });
    assert.equal(out.name, 'video-60-30fps.mp4');
    const p = await probe(out.bytes);
    assert.deepEqual([p.video.width, p.video.height], [640, 360], 'its own size');
    near(assert, p.video.frames, 180, 2, 'frames');
    near(assert, p.video.duration, 6, 0.1, 'seconds');
    near(assert, p.audio.duration, 6, 0.2, 'the sound, in seconds');
    p.video.times.forEach((t, i) => near(assert, t, i / 30, 0.004, `frame ${i} at`));
    // A video with no more than that stays as it is, and says there's nothing to do.
    await drop('video-hd.mp4');
    await sees('nothing to shrink');
    assert.equal(await rate.getByRole('radio', { name: 'As it is', exact: true }).getAttribute('aria-checked'), 'true');
    await shot('fewer', 390);
  },

  async 'under the target already: nothing to shrink, nothing to save'({ open, drop, page, assert, sees }) {
    await open('/shrink-a-video');
    await drop('video-hd.mp4');
    await sees('already, under 25 MB: nothing to shrink');
    await page.waitForTimeout(300);
    const save = page.locator('button.save');
    assert.ok(!(await save.count()) || (await save.isDisabled()), 'no Save');
  },

  async 'a target too small for the length says what it takes, with and without the sound'({ open, drop, page, assert, sees }) {
    await open('/shrink-a-video');
    await drop('video-hd.mp4');
    await target(page, '0.1');
    await sees('100 KB is too small for 10.0 s of video: it takes at least 400 KB, or 300 KB without the sound.');
    const save = page.locator('button.save');
    assert.ok(!(await save.count()) || (await save.isDisabled()), 'no Save');
  },

  async 'Cancel stops it; Shrink it starts again'({ open, drop, page, save, assert, sees }) {
    await open('/shrink-a-video');
    await drop('video-hd.mp4');
    await target(page, '2');
    await page.getByRole('button', { name: 'Cancel' }).click();
    await sees('Stopped.');
    await page.getByRole('button', { name: 'Shrink it' }).click();
    const out = await save({ timeout: 60_000 });
    assert.ok(out.bytes.length <= 2e6);
  },

  async 'after Cancel, a changed option shrinks again by itself; back on the stopped one it stays stopped'({ open, drop, page, save, assert, sees, choose }) {
    await open('/shrink-a-video');
    await drop('video-big.mov');
    await choose('Target', '10 MB');
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await sees('Stopped.');
    await page.waitForTimeout(500);
    assert.equal(await page.getByText(/Shrinking…|A little smaller…/).count(), 0, 'nothing goes on after Cancel');
    // Before 2026-11-29 only the target started it again: the size and the sound left it stopped.
    await choose('Size', '480p');
    const out = await save({ timeout: 120_000 });
    assert.ok(out.bytes.length <= 10e6, `${out.bytes.length}`);
    assert.ok((await probe(out.bytes)).video.height <= 480);
    // Auto picked 720p for 10 MB: back on that, it's what was stopped, and it waits to be asked.
    await choose('Size', '720p');
    await sees('Stopped.');
    await page.getByRole('button', { name: 'Shrink it', exact: true }).click();
    // (The sample is noise, which no encoder squeezes: the second pass may take a smaller frame.)
    assert.ok((await save({ timeout: 120_000 })).bytes.length <= 10e6);
  },

  async 'a video dropped on the home is suggested here with its size'({ open, drop, page, sees }) {
    await open('/');
    await drop('video-hd.mp4');
    await page.getByRole('link', { name: /smaller still/ }).first().click();
    await page.waitForSelector('main[data-ready]');
    await sees('already, under 25 MB');
  },

  async 'fits a phone'({ open, drop, page, fitsPhone }) {
    await open('/shrink-a-video');
    await drop('video-hd.mp4');
    await target(page, '2');
    await fitsPhone();
  },

  async 'fits a phone with a long German file name, shrunk (en)'({ open, page, fitsPhone, bytes, save, assert, shot }) {
    await open('/shrink-a-video');
    await dropLong(page, bytes);
    await target(page, '2');
    await fitsPhone();
    const out = await save({ timeout: 60_000 });
    // WebKit hands the name over decomposed (an umlaut as u and a combining mark), as macOS keeps it.
    assert.equal(out.name.normalize('NFC'), LONG.replace('.mp4', '-small.mp4'));
    await fitsPhone();
    await shot('long-phone', 390);
  },

  async 'fits a phone with a long German file name, shrunk (de)'({ open, page, fitsPhone, bytes, save, shot }) {
    await german(page);
    await open('/shrink-a-video');
    await dropLong(page, bytes);
    await page.getByRole('radiogroup', { name: 'Ziel' }).getByRole('radio', { name: 'Eigenes', exact: true }).click();
    await page.getByLabel('Dein eigenes Ziel in MB').fill('2');
    await fitsPhone();
    await save({ timeout: 60_000 });
    await fitsPhone();
    await shot('long-phone-de', 390);
  },
};
