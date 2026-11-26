import { test } from 'node:test';
import assert from 'node:assert/strict';
import { frameTimes, playLength, delays, gifFrame, widthsFor, estimate, loopBitrate, GIF_MAX, RATES, WIDTHS, SPEEDS } from '../../src/tools/gif/gif.ts';

test('the choices offered', () => {
  assert.equal(GIF_MAX, 30);
  assert.deepEqual([...RATES], [10, 15, 20]);
  assert.deepEqual([...WIDTHS], [320, 480, 640]);
  assert.deepEqual([...SPEEDS], [0.5, 1, 1.5, 2]);
});

test('the moments the frames are taken at: the rate of the result, the speed in the step', () => {
  assert.deepEqual(frameTimes({ start: 0, end: 1 }, 10, 1), [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]);
  assert.equal(frameTimes({ start: 0, end: 5 }, 15, 1).length, 75);
  // Twice as fast: every other moment, half the frames.
  assert.deepEqual(frameTimes({ start: 2, end: 3 }, 10, 2), [2, 2.2, 2.4, 2.6, 2.8]);
  // Half as fast: twice the frames for the same stretch.
  assert.equal(frameTimes({ start: 0, end: 2 }, 10, 0.5).length, 40);
  // Never none.
  assert.deepEqual(frameTimes({ start: 4, end: 4.01 }, 10, 1), [4]);
  assert.equal(playLength({ start: 2, end: 6 }, 2), 2);
  assert.equal(playLength({ start: 0, end: 3 }, 0.5), 6);
});

test('delays in hundredths that add up to the second: 15 a second is 70, 60, 70 …', () => {
  const d15 = delays(15, 15);
  assert.ok(d15.every((d) => d === 60 || d === 70));
  assert.equal(d15.reduce((a, b) => a + b, 0), 1000);
  assert.deepEqual(delays(3, 15), [70, 60, 70]);
  assert.ok(delays(20, 20).every((d) => d === 50));
  assert.ok(delays(10, 10).every((d) => d === 100));
  assert.equal(delays(75, 15).reduce((a, b) => a + b, 0), 5000);
});

test('the frame: the width asked for (or the picture’s own), even sides, a centred square when cropped', () => {
  assert.deepEqual(gifFrame(1280, 720, 480, 'none'), { width: 480, height: 270, crop: null });
  assert.deepEqual(gifFrame(1280, 720, 480, 'square'), { width: 480, height: 480, crop: { left: 280, top: 0, width: 720, height: 720 } });
  // Upright: the square from the middle of its height.
  assert.deepEqual(gifFrame(720, 1280, 320, 'square'), { width: 320, height: 320, crop: { left: 0, top: 280, width: 720, height: 720 } });
  assert.deepEqual(gifFrame(720, 1280, 480, 'none'), { width: 480, height: 854, crop: null });
  // Narrower than asked: its own width.
  assert.deepEqual(gifFrame(400, 300, 640, 'none'), { width: 400, height: 300, crop: null });
});

test('the widths a picture offers: those it reaches, and its own when smaller than the biggest', () => {
  assert.deepEqual(widthsFor(1280), [320, 480, 640]);
  assert.deepEqual(widthsFor(640), [320, 480, 640]);
  assert.deepEqual(widthsFor(400), [320, 400]);
  assert.deepEqual(widthsFor(300), [300]);
});

test('the estimate grows with pixels and frames; an MP4 loop is far smaller', () => {
  const gif = estimate('gif', 480, 270, 75, 15);
  assert.ok(gif > 4e6 && gif < 6e6, `${gif}`);
  assert.ok(estimate('gif', 640, 360, 75, 15) > gif);
  assert.ok(estimate('gif', 480, 270, 150, 15) > gif);
  const mp4 = estimate('mp4', 480, 270, 75, 15);
  assert.ok(mp4 < gif / 5, `${mp4}`);
  assert.equal(loopBitrate(160, 90, 10), 300_000);
  assert.equal(loopBitrate(640, 360, 20), 921_600);
});
