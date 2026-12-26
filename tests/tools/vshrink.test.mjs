import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RATES, budget, heightFor, fitHeight, leastBytes, plan, rateFor, smaller, thinned, mb, SOUND_BPS, MIN_VIDEO_BPS, TARGETS } from '../../src/tools/vshrink/vshrink.ts';

test('the targets offered, in decimal MB', () => {
  assert.deepEqual([...TARGETS], [10, 25, 50, 100]);
  assert.equal(mb(25), 25_000_000);
  assert.equal(mb(19.5), 19_500_000);
});

test('what a target leaves for the picture: 8 bits a byte, over the length, less the MP4 and the sound', () => {
  // 25 MB over 2 minutes: 1.667 Mb/s, 0.93 of it for the frames, 96 kb/s of that the sound's.
  assert.deepEqual(budget(mb(25), 120, true), { video: Math.floor(((25e6 * 8) / 120) * 0.93 - SOUND_BPS), audio: SOUND_BPS });
  assert.equal(budget(mb(25), 120, true).video, 1_454_000);
  // Without the sound, the picture has it all.
  assert.equal(budget(mb(25), 120, false).video, 1_550_000);
  assert.equal(budget(mb(1), 10, true).video, 648_000);
});

test('the height a bitrate looks good at', () => {
  assert.equal(heightFor(400_000), 480);
  assert.equal(heightFor(1_000_000), 480);
  assert.equal(heightFor(1_000_001), 720);
  assert.equal(heightFor(2_500_000), 720);
  assert.equal(heightFor(4_000_000), 1080);
});

test('the size: the short side capped, the shape kept, both sides even, never larger', () => {
  assert.deepEqual(fitHeight(1920, 1080, 720), { width: 1280, height: 720 });
  assert.deepEqual(fitHeight(1280, 720, 480), { width: 854, height: 480 });
  // Upright, as a phone films: the width is the short side.
  assert.deepEqual(fitHeight(1080, 1920, 480), { width: 480, height: 854 });
  // Already small: as it is (made even).
  assert.deepEqual(fitHeight(640, 360, 720), { width: 640, height: 360 });
  assert.deepEqual(fitHeight(641, 359, 720), { width: 642, height: 360 });
});

test('the least a target can be for a length: the picture’s floor and the sound', () => {
  assert.equal(leastBytes(60, false), Math.ceil(((MIN_VIDEO_BPS / 0.93) * 60) / 8));
  assert.ok(leastBytes(60, true) > leastBytes(60, false));
  // An hour needs about 2 MB a minute with sound.
  assert.ok(leastBytes(3600, true) > 110e6 && leastBytes(3600, true) < 125e6);
});

test('a plan: the bitrate, the height it picks, the size, out of reach when the floor is', () => {
  const hd = { width: 1280, height: 720, bps: 2_560_000 };
  const p = plan(mb(1), 10, true, hd);
  assert.deepEqual(p, { video: 648_000, audio: SOUND_BPS, width: 854, height: 480, cap: 480, tooSmall: false });
  // Asked for 720p: the bitrate stays, the size follows the ask.
  assert.deepEqual(plan(mb(1), 10, true, hd, 720), { video: 648_000, audio: SOUND_BPS, width: 1280, height: 720, cap: 720, tooSmall: false });
  // A target bigger than the picture needs: never more bits than it has.
  assert.equal(plan(mb(100), 10, true, hd).video, 2_560_000);
  assert.equal(plan(mb(100), 10, true, hd).cap, 1080);
  // 0.1 MB for 10 s: out of reach.
  assert.equal(plan(mb(0.1), 10, true, hd).tooSmall, true);
  assert.equal(plan(mb(0.3), 10, false, hd).tooSmall, false);
  // Upright: 480p is 480 wide.
  const p2 = plan(mb(0.5), 4, true, { width: 720, height: 1280, bps: 2_000_000 });
  assert.deepEqual([p2.width, p2.height], [480, 854]);
});

test('a smaller frame for a second try: both sides by how far over, and a little more, even', () => {
  // 619 KB for a 600 KB target at 854 × 480.
  assert.deepEqual(smaller(854, 480, 600 / 619), { width: 762, height: 428 });
  assert.deepEqual(smaller(480, 854, 0.5), { width: 220, height: 392 });
  // Never bigger, never nothing.
  assert.deepEqual(smaller(640, 360, 2), { width: 588, height: 332 });
  assert.deepEqual(smaller(16, 16, 0.001), { width: 2, height: 2 });
});

test('fewer frames a second: only below what the video has, and a bitrate to match', () => {
  assert.deepEqual([...RATES], [60, 30, 25, 24]);
  assert.equal(rateFor(30, 60), 30);
  assert.equal(rateFor(60, 60), null, 'what it has already');
  assert.equal(rateFor(30, 29.97), null, '29.97 is 30');
  assert.equal(rateFor(60, 59.94), null);
  assert.equal(rateFor(60, 30), null, 'up would have to invent frames');
  assert.equal(rateFor('as', 60), null);
  assert.equal(thinned(8e6, 60, null), 8e6);
  const half = thinned(8e6, 60, 30);
  assert.ok(half > 4e6 && half < 8e6, `${half}`);
  // Under the target already, only the frames go: the size stays, whatever Auto would pick.
  const small = { width: 1920, height: 1080, bps: 900_000 };
  assert.equal(plan(mb(25), 10, true, small).height, 480);
  assert.equal(plan(mb(25), 10, true, small, 'same').height, 1080);
});
