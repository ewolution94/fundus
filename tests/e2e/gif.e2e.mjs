// F-703 Video to GIF, with the Video shelf's samples (tests/fixtures/make-video.mjs). Every GIF is
// read back block by block: its size, how many frames, each frame's delay, and the loop for ever;
// every looping MP4 with Mediabunny in Node (probe() from trim's tests).

import { probe, near, edges } from './trim.e2e.mjs';

/** Types a time into Start or End and confirms it. */
async function type(page, label, value) {
  await page.getByLabel(label, { exact: true }).fill(value);
  await page.keyboard.press('Enter');
}

/** A GIF's logical size, its frames' delays (in hundredths) and whether it loops for ever. */
export function gifInfo(b) {
  const ascii = (at, n) => String.fromCharCode(...b.subarray(at, at + n));
  const u16 = (at) => b[at] | (b[at + 1] << 8);
  const info = { head: ascii(0, 6), width: u16(6), height: u16(8), delays: [], loops: null, frames: 0 };
  let i = 13;
  if (b[10] & 0x80) i += 3 * (1 << ((b[10] & 7) + 1));
  const skipBlocks = () => {
    while (b[i] !== 0) i += b[i] + 1;
    i++;
  };
  while (i < b.length) {
    const tag = b[i];
    if (tag === 0x3b) break;
    if (tag === 0x21) {
      const label = b[i + 1];
      if (label === 0xf9) info.delays.push(u16(i + 4));
      if (label === 0xff && ascii(i + 3, 11) === 'NETSCAPE2.0') info.loops = u16(i + 16);
      i += 2;
      skipBlocks();
    } else if (tag === 0x2c) {
      info.frames++;
      const packed = b[i + 9];
      i += 10;
      if (packed & 0x80) i += 3 * (1 << ((packed & 7) + 1));
      i++; // LZW minimum code size
      skipBlocks();
    } else throw new Error(`unexpected block 0x${tag.toString(16)} at ${i}`);
  }
  return info;
}

export default {
  async 'the first five seconds as a GIF: 480 px, 15 a second, every second of frames a second'({ open, drop, page, assert, save, sees, shot }) {
    await open('/video-to-gif');
    await drop('video-hd.mp4');
    await edges(page);
    await sees('480 × 270');
    await page.getByRole('button', { name: 'Make the GIF' }).click();
    const out = await save({ timeout: 60_000 });
    assert.equal(out.name, 'video-hd.gif');
    const g = gifInfo(out.bytes);
    assert.equal(g.head, 'GIF89a');
    assert.deepEqual([g.width, g.height], [480, 270]);
    assert.equal(g.frames, 75);
    assert.equal(g.loops, 0, 'loops for ever');
    assert.equal(g.delays.reduce((a, b) => a + b, 0), 500, 'five seconds of delays');
    await shot('gif', 1280);
    await shot('gif-phone', 390);
  },

  async 'an MP4 loop: 10 a second, 320 px, twice as fast, silent'({ open, drop, page, choose, save, assert, sees, shot }) {
    await open('/video-to-gif');
    await drop('video-hd.mp4');
    await edges(page);
    await choose('Format', 'MP4 loop');
    await choose('Frames', '10 fps');
    await choose('Width', '320 px');
    await choose('Speed', '2×');
    await type(page, 'Start', '2');
    await type(page, 'End', '6');
    await sees('320 × 180 · 2.0 s · 20 frames');
    await sees('About');
    await page.getByRole('button', { name: 'Make the MP4' }).click();
    const out = await save({ timeout: 60_000 });
    assert.equal(out.name, 'video-hd-loop.mp4');
    const p = await probe(out.bytes);
    assert.equal(p.format, 'MP4');
    assert.equal(p.video.codec, 'avc');
    assert.deepEqual([p.video.width, p.video.height], [320, 180]);
    assert.equal(p.audio, null, 'silent');
    assert.equal(p.video.frames, 20);
    near(assert, p.video.duration, 2, 0.05, 'seconds');
    await page.locator('figure.made video[loop]').waitFor();
    await shot('loop', 1280);
    await shot('loop-phone', 390);
  },

  async 'a square from the middle of an upright video'({ open, drop, page, choose, save, assert, sees }) {
    await open('/video-to-gif');
    await drop('video-portrait.mov');
    await edges(page);
    await choose('Crop', 'Square');
    await choose('Width', '320 px');
    await sees('320 × 320 · 4.0 s · 60 frames');
    await page.getByRole('button', { name: 'Make the GIF' }).click();
    const out = await save({ timeout: 60_000 });
    assert.equal(out.name, 'video-portrait.gif');
    const g = gifInfo(out.bytes);
    assert.deepEqual([g.width, g.height], [320, 320]);
    assert.equal(g.frames, 60);
  },

  async 'half as fast: twice the frames, each as long as at the rate picked'({ open, drop, page, choose, save, assert, sees }) {
    await open('/video-to-gif');
    await drop('video-hd.mp4');
    await edges(page);
    await choose('Frames', '10 fps');
    await choose('Speed', '0.5×');
    await type(page, 'End', '1');
    await sees('480 × 270 · 2.0 s · 20 frames');
    await page.getByRole('button', { name: 'Make the GIF' }).click();
    const out = await save({ timeout: 60_000 });
    const g = gifInfo(out.bytes);
    assert.equal(g.frames, 20);
    assert.ok(g.delays.every((d) => d === 10), `${g.delays}`);
  },

  async 'at most 30 seconds: the edge stops there, and no Whole video for a longer one'({ open, drop, page, assert, sees }) {
    await open('/video-to-gif');
    await drop('video-long.mp4');
    await edges(page);
    await sees('320 × 180 · 5.0 s · 75 frames');
    assert.equal(await page.getByRole('button', { name: 'Whole video' }).count(), 0);
    await type(page, 'End', '40');
    assert.equal(await page.getByLabel('End', { exact: true }).inputValue(), '0:30.00');
    await type(page, 'Start', '20');
    await sees('320 × 180 · 10.0 s · 150 frames');
    const end = page.getByRole('slider', { name: 'End of the part kept' });
    await end.focus();
    await page.keyboard.press('End');
    assert.equal(await end.getAttribute('aria-valuetext'), '0:40.00');
    const start = page.getByRole('slider', { name: 'Start of the part kept' });
    await start.focus();
    await page.keyboard.press('Home');
    assert.equal(await start.getAttribute('aria-valuetext'), '0:10.00', 'the start stops 30 s before the end');
  },

  async 'Cancel while making; another setting puts the result away'({ open, drop, page, choose, assert, sees, shot }) {
    await open('/video-to-gif');
    await drop('video-hd.mp4');
    await edges(page);
    await choose('Frames', '20 fps');
    await choose('Width', '640 px');
    await page.getByRole('button', { name: 'Make the GIF' }).click();
    // The progress and Cancel sit in the Result row, as in Shrink a video.
    const row = page.locator('dl.spec > div', { has: page.locator('dt', { hasText: 'Result' }) });
    await row.getByText(/Frame \d+ of \d+…/).waitFor();
    await shot('making-1280', 1280);
    assert.equal(await page.getByRole('button', { name: 'Make the GIF' }).count(), 0, 'no Make while it makes');
    await row.getByRole('button', { name: 'Cancel', exact: true }).click();
    await page.getByRole('button', { name: 'Make the GIF' }).waitFor();
    assert.equal(await page.locator('figure.made').count(), 0);
    assert.equal(await page.locator('.note.bad').count(), 0, 'no failure');
    await page.locator('dl.spec dt', { hasText: 'Size' }).waitFor();
    // A short one, made; then another speed: the result is for other settings, so it goes.
    await choose('Frames', '10 fps');
    await choose('Width', '320 px');
    await type(page, 'End', '1');
    await page.getByRole('button', { name: 'Make the GIF' }).click();
    await page.locator('figure.made img').waitFor({ timeout: 30_000 });
    await sees('Result');
    await choose('Speed', '2×');
    await page.getByRole('button', { name: 'Make the GIF' }).waitFor();
    assert.equal(await page.locator('figure.made').count(), 0);
  },

  async 'a video dropped on the home is suggested here'({ open, drop, page }) {
    await open('/');
    await drop('video-vp9.webm');
    await page.getByRole('link', { name: /A stretch of it as a GIF/ }).first().click();
    await page.waitForSelector('main[data-ready]');
    await edges(page);
    await page.getByRole('button', { name: 'Make the GIF' }).waitFor();
  },

  async 'fits a phone'({ open, drop, page, fitsPhone }) {
    await open('/video-to-gif');
    await drop('video-hd.mp4');
    await edges(page);
    await fitsPhone();
  },
};
