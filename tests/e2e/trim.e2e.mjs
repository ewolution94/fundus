// F-701 Trim a video, with the Video shelf's samples (tests/fixtures/make-video.mjs): video-hd.mp4
// (10 s, 1280 × 720, H.264 + AAC, key frames every 2 s), video-portrait.mov (4 s, turned upright by
// its metadata), video-vp9.webm (6 s, VP9 + Opus, key frames every 2 s) and video-silent.mp4 (no
// sound). Every saved file is read back with Mediabunny in Node: its container, its tracks and
// codecs, its length and where its picture starts.

import { ALL_FORMATS, BufferSource, EncodedPacketSink, Input } from 'mediabunny';

/** What a saved video holds, read with Mediabunny (shared by vshrink's and gif's tests). */
export async function probe(bytes) {
  const input = new Input({ source: new BufferSource(bytes), formats: ALL_FORMATS });
  const video = await input.getPrimaryVideoTrack();
  const audio = await input.getPrimaryAudioTrack();
  const out = { format: (await input.getFormat()).name, duration: await input.computeDuration(), video: null, audio: null };
  if (video) {
    const sink = new EncodedPacketSink(video);
    out.video = {
      codec: await video.getCodec(),
      width: await video.getDisplayWidth(),
      height: await video.getDisplayHeight(),
      rotation: await video.getRotation(),
      first: (await sink.getFirstPacket())?.timestamp,
      duration: await input.computeDuration([video]),
      frames: (await video.computePacketStats()).packetCount,
    };
  }
  if (audio) out.audio = { codec: await audio.getCodec(), channels: await audio.getNumberOfChannels(), duration: await input.computeDuration([audio]) };
  input.dispose();
  return out;
}

export const near = (assert, value, expected, tolerance, what) => assert.ok(Math.abs(value - expected) <= tolerance, `${what}: ${value}, expected ${expected} ± ${tolerance}`);

/** Waits for the video to be in: its edges on the strip. */
export const edges = (page) => page.getByRole('slider', { name: 'Start of the part kept' }).waitFor();

/** Types a time into Start or End and confirms it. */
async function type(page, label, value) {
  await page.getByLabel(label, { exact: true }).fill(value);
  await page.keyboard.press('Enter');
}

export default {
  async 'fast: copies the frames from the key frame before the start, and says where it starts'({ open, drop, page, save, assert, sees, shot }) {
    await open('/trim-a-video');
    await drop('video-hd.mp4');
    await edges(page);
    await type(page, 'Start', '3');
    await type(page, 'End', '7.5');
    await sees('0:02.00, the key frame before 0:03.00');
    const out = await save();
    assert.equal(out.name, 'video-hd-trimmed.mp4');
    const p = await probe(out.bytes);
    assert.equal(p.format, 'MP4');
    assert.equal(p.video.codec, 'avc');
    assert.deepEqual([p.video.width, p.video.height], [1280, 720]);
    assert.equal(p.audio.codec, 'aac');
    assert.equal(p.video.first, 0, 'the picture starts at 0');
    near(assert, p.video.duration, 5.5, 0.1, 'from the key frame at 2 s to 7.5 s');
    await sees('0:05.50');
    await shot('fast', 1280);
    await shot('fast-phone', 390);
  },

  async 'exact: from the very frame, encoded again, the picture and the sound as long as the part'({ open, drop, page, save, assert, choose, sees }) {
    await open('/trim-a-video');
    await drop('video-hd.mp4');
    await edges(page);
    await choose('Cut', 'Exact');
    await type(page, 'Start', '3');
    await type(page, 'End', '7.5');
    await sees('0:04.50 of 0:10.00');
    const out = await save({ timeout: 90_000 });
    assert.equal(out.name, 'video-hd-trimmed.mp4');
    const p = await probe(out.bytes);
    assert.equal(p.video.codec, 'avc');
    assert.deepEqual([p.video.width, p.video.height], [1280, 720]);
    near(assert, p.video.first, 0, 0.05, 'the picture starts at');
    near(assert, p.video.duration, 4.5, 0.1, 'picture seconds');
    near(assert, p.video.frames, 112, 3, 'frames at 25 a second');
    assert.equal(p.audio.codec, 'aac');
    near(assert, p.audio.duration, 4.5, 0.1, 'sound seconds');
    await sees('MP4 · H.264 · AAC');
  },

  async 'without the sound: the picture alone, on a key frame'({ open, drop, page, save, assert, check, sees }) {
    await open('/trim-a-video');
    await drop('video-hd.mp4');
    await edges(page);
    await type(page, 'Start', '4');
    await type(page, 'End', '6');
    await check('Leave out the sound', true);
    await sees('0:04.00, on a key frame');
    const out = await save();
    const p = await probe(out.bytes);
    assert.equal(p.audio, null, 'no sound track');
    near(assert, p.video.duration, 2, 0.1, 'seconds');
    await sees('MP4 · H.264, no sound');
  },

  async 'a WebM stays a WebM, fast and exact'({ open, drop, page, save, assert, choose, sees }) {
    await open('/trim-a-video');
    await drop('video-vp9.webm');
    await edges(page);
    await sees('640 × 360');
    await type(page, 'Start', '3');
    await type(page, 'End', '5');
    await sees('0:02.00, the key frame before 0:03.00');
    let out = await save();
    assert.equal(out.name, 'video-vp9-trimmed.webm');
    let p = await probe(out.bytes);
    assert.equal(p.format, 'WebM');
    assert.equal(p.video.codec, 'vp9');
    assert.equal(p.audio.codec, 'opus');
    near(assert, p.video.duration, 3, 0.1, 'from the key frame at 2 s to 5 s');
    await choose('Cut', 'Exact');
    out = await save({ timeout: 90_000 });
    assert.equal(out.name, 'video-vp9-trimmed.webm');
    p = await probe(out.bytes);
    assert.equal(p.format, 'WebM');
    assert.equal(p.video.codec, 'vp9');
    near(assert, p.video.duration, 2, 0.1, 'from 3 s to 5 s');
  },

  async 'an upright phone video: shown upright, saved upright as an MP4'({ open, drop, page, save, assert, sees, shot }) {
    await open('/trim-a-video');
    await drop('video-portrait.mov');
    await edges(page);
    await sees('720 × 1280');
    await sees('MOV · H.264 · AAC');
    await type(page, 'End', '3');
    const out = await save();
    assert.equal(out.name, 'video-portrait-trimmed.mp4');
    const p = await probe(out.bytes);
    assert.equal(p.format, 'MP4');
    assert.deepEqual([p.video.width, p.video.height], [720, 1280]);
    assert.equal(p.audio.channels, 1);
    near(assert, p.video.duration, 3, 0.1, 'seconds');
    await shot('portrait', 1280);
    await shot('portrait-phone', 390);
  },

  async 'a video without sound says so, and saves the picture'({ open, drop, page, save, assert, sees }) {
    await open('/trim-a-video');
    await drop('video-silent.mp4');
    await edges(page);
    await sees('This video has no sound.');
    assert.equal(await page.getByRole('switch', { name: 'Leave out the sound' }).count(), 0);
    await type(page, 'End', '2');
    const out = await save();
    const p = await probe(out.bytes);
    assert.equal(p.audio, null);
    assert.deepEqual([p.video.width, p.video.height], [640, 480]);
    near(assert, p.video.duration, 2, 0.1, 'seconds');
  },

  async 'the edges by keys and by the mouse: a tenth, a frame, a second, dragged'({ open, drop, page, save, assert, sees }) {
    await open('/trim-a-video');
    await drop('video-hd.mp4');
    await edges(page);
    const start = page.getByRole('slider', { name: 'Start of the part kept' });
    await start.focus();
    for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
    assert.equal(await start.getAttribute('aria-valuetext'), '0:00.50');
    await page.keyboard.press('Shift+ArrowRight');
    assert.equal(await start.getAttribute('aria-valuetext'), '0:00.52', 'on to the next frame at 25 a second');
    await page.keyboard.press('PageUp');
    assert.equal(await start.getAttribute('aria-valuetext'), '0:01.52');
    assert.equal(await page.getByLabel('Start', { exact: true }).inputValue(), '0:01.52');
    await sees('0:00.00, the key frame before 0:01.52');
    // The end edge, dragged to the middle of the strip.
    const end = page.getByRole('slider', { name: 'End of the part kept' });
    const track = await page.locator('.strip .track').boundingBox();
    const box = await end.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(track.x + track.width / 2, box.y + box.height / 2, { steps: 8 });
    await page.mouse.up();
    const [m, sec] = (await end.getAttribute('aria-valuetext')).split(':');
    const at = Number(m) * 60 + Number(sec);
    near(assert, at, 5, 0.1, 'the end, dragged to the middle');
    const out = await save();
    const p = await probe(out.bytes);
    near(assert, p.video.duration, at, 0.1, 'from the key frame at 0 to the end dragged');
  },

  async 'Play plays the part kept and stops at its end'({ open, drop, page, assert, sees, engine }) {
    await open('/trim-a-video');
    await drop('video-vp9.webm');
    await edges(page);
    await type(page, 'Start', '4');
    await type(page, 'End', '5');
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    const cant = page.getByText('This browser can’t play it here');
    const stop = page.getByRole('button', { name: 'Stop', exact: true });
    await Promise.race([stop.waitFor(), cant.waitFor()]);
    if (await cant.count()) {
      assert.equal(engine, 'webkit', 'only WebKit may not play a WebM in the page');
      return;
    }
    // A second of the part, and it stops by itself, at its end.
    await page.getByRole('button', { name: 'Play', exact: true }).waitFor({ timeout: 5000 });
    const t = await page.locator('video').evaluate((v) => v.currentTime);
    near(assert, t, 5, 0.25, 'stopped at');
  },

  async 'not a video: says so, and nothing to save'({ open, drop, page, assert, sees }) {
    await open('/trim-a-video');
    await drop('notes.txt');
    await sees('notes.txt isn’t a video.');
    assert.equal(await page.locator('button.save').count(), 0);
  },

  async 'a video dropped on the home is suggested here, and comes in; names kept the same'({ open, drop, page, save, assert, sees }) {
    await open('/');
    await page.evaluate(() => localStorage.setItem('fundus:shared', JSON.stringify({ names: 'same' })));
    await page.reload();
    await drop('video-hd.mp4');
    await sees('Cut its start and end');
    await sees('A stretch of it as a GIF');
    await sees('smaller still');
    await page.getByRole('link', { name: /Cut its start and end/ }).first().click();
    await page.waitForSelector('main[data-ready]');
    await edges(page);
    await type(page, 'End', '4');
    const out = await save();
    assert.equal(out.name, 'video-hd.mp4');
  },

  async 'the result goes on to the sound tools only when it has sound'({ open, drop, page, check, assert }) {
    const next = page.getByRole('navigation', { name: 'Go on with the result' });
    const sound = next.getByRole('link', { name: /Convert audio|Loudness/ });
    await open('/trim-a-video');
    await drop('video-hd.mp4');
    await edges(page);
    await next.getByRole('link', { name: /Convert audio/ }).waitFor();
    await next.getByRole('link', { name: /Loudness/ }).waitFor();
    // Left out, the sound goes: so do its tools.
    await check('Leave out the sound', true);
    await page.waitForFunction(() => {
      const text = document.querySelector('nav[aria-label="Go on with the result"]')?.textContent ?? '';
      return /Shrink a video/.test(text) && /Video to GIF/.test(text) && !/Convert audio|Loudness/.test(text);
    });
    await check('Leave out the sound', false);
    await open('/trim-a-video');
    await drop('video-silent.mp4');
    await edges(page);
    await next.getByRole('link', { name: /Shrink a video/ }).waitFor();
    assert.equal(await sound.count(), 0, 'none for a video without sound');
  },

  async 'fits a phone'({ open, drop, page, fitsPhone, save }) {
    await open('/trim-a-video');
    await drop('video-hd.mp4');
    await edges(page);
    await save();
    await fitsPhone();
  },
};
