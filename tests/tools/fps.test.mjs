import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RATES, CHOICES, rateOf, allowed, firstAllowed, bpsFor, plan, formatFps, fpsSuffix, stretcher, round2, MIN_BPS, SOUND_BPS } from '../../src/tools/fps/fps.ts';

test('the buttons offered: the five rates, with Half and Double around them', () => {
  assert.deepEqual([...RATES], [24, 25, 30, 50, 60]);
  assert.deepEqual(CHOICES, ['half', '24', '25', '30', '50', '60', 'double']);
});

test('Half and Double read off the video’s own rate, on a hundredth', () => {
  assert.equal(rateOf('half', 60), 30);
  assert.equal(rateOf('half', 25), 12.5);
  assert.equal(rateOf('half', 29.97), 14.99);
  assert.equal(rateOf('double', 25), 50);
  assert.equal(rateOf('30', 59.94), 30);
  assert.equal(round2(59.939999999), 59.94);
});

test('keeping the length, only rates under the video’s own: no frame is ever invented', () => {
  // A 60 fps clip: down to 50, 30, 25 or 24 (Half would be 30, which has its own button).
  for (const c of ['24', '25', '30', '50']) assert.ok(allowed(c, 60, 'length'), c);
  assert.ok(!allowed('half', 60, 'length'), 'half of 60 is the 30 button');
  assert.ok(!allowed('60', 60, 'length'), 'the rate it has already');
  assert.ok(!allowed('double', 60, 'length'), 'up would have to invent frames');
  // A 25 fps clip: 24 and half only.
  assert.deepEqual(CHOICES.filter((c) => allowed(c, 25, 'length')), ['half', '24']);
  // A 24 fps clip has nothing to go down to but half.
  assert.deepEqual(CHOICES.filter((c) => allowed(c, 24, 'length')), ['half']);
});

test('keeping every frame, any rate but the one it has: slower below it, faster above', () => {
  // Half of 30 is 15, which has no button; double is 60, which has one.
  assert.deepEqual(CHOICES.filter((c) => allowed(c, 30, 'frames')), ['half', '24', '25', '50', '60']);
  assert.ok(allowed('60', 30, 'frames'), 'twice as fast, no frame invented');
  assert.ok(!allowed('30', 30, 'frames'));
  // Past 240 fps nothing is offered: a 120 fps clip can't be doubled.
  assert.ok(!allowed('double', 130, 'frames'));
  assert.ok(allowed('double', 110, 'frames'), 'to 220 fps');
});

test('a video that can’t have the rate last chosen gets the nearest it can', () => {
  assert.equal(firstAllowed(60, 'length', '30'), '30', 'the one chosen before');
  assert.equal(firstAllowed(24, 'length', '30'), 'half', 'nothing under 24 but half');
  assert.equal(firstAllowed(25, 'length', '60'), 'half', 'half of 25 is 12.5');
  assert.equal(firstAllowed(30, 'frames', '30'), 'half', 'the rate it has already: half of it instead');
  assert.equal(firstAllowed(1, 'length', '24'), null, 'a slideshow can go no lower');
});

test('the bitrate: with the frames, keeping every one; by less when frames go', () => {
  // 60 → 30 keeping every frame: the same frames over twice the time, so half the rate.
  assert.equal(bpsFor(8e6, 60, 30, 'frames'), 4e6);
  assert.equal(bpsFor(8e6, 30, 60, 'frames'), 16e6, 'twice as fast: twice the rate');
  // 60 → 30 dropping frames: each frame left costs a little more than its share.
  const dropped = bpsFor(8e6, 60, 30, 'length');
  assert.ok(dropped > 4e6 && dropped < 8e6, `${dropped}`);
  assert.equal(dropped, Math.round(8e6 * Math.pow(0.5, 0.75)));
  // A video with no bitrate of its own is taken for a middling one, and nothing goes out of bounds.
  assert.ok(bpsFor(0, 60, 30, 'length') > MIN_BPS);
  assert.equal(bpsFor(100, 60, 30, 'length'), MIN_BPS);
  assert.equal(bpsFor(80e6, 30, 60, 'frames'), 40e6);
});

test('keeping the length: the length stays, the frames go, the sound is untouched', () => {
  const p = plan({ fps: 60, duration: 10, bps: 8e6, sound: true }, 'length', 30);
  assert.equal(p.duration, 10);
  assert.equal(p.fromFrames, 600);
  assert.equal(p.frames, 300);
  assert.equal(p.stretch, 1);
  assert.equal(p.bytes, Math.round(((p.bps + SOUND_BPS) * 10) / 8 * 1.03));
});

test('keeping every frame: every frame stays and the clip runs slower, or faster', () => {
  const slow = plan({ fps: 60, duration: 10, bps: 8e6, sound: true }, 'frames', 30);
  assert.equal(slow.frames, 600, 'not one lost');
  assert.equal(slow.frames, slow.fromFrames);
  assert.equal(slow.stretch, 2);
  assert.equal(slow.duration, 20);
  const fast = plan({ fps: 30, duration: 10, bps: 4e6, sound: false }, 'frames', 60);
  assert.equal(fast.frames, 300);
  assert.equal(fast.duration, 5);
  assert.equal(fast.stretch, 0.5);
  // Twice as long at half the rate: about the size it was.
  assert.ok(Math.abs(slow.bytes - plan({ fps: 60, duration: 10, bps: 8e6, sound: true }, 'length', 60).bytes) < 0.05 * slow.bytes);
});

test('rates and file names as people read them', () => {
  assert.equal(formatFps(30, 'point'), '30');
  assert.equal(formatFps(29.97, 'point'), '29.97');
  assert.equal(formatFps(29.97, 'comma'), '29,97');
  assert.equal(formatFps(12.5, 'comma'), '12,5');
  assert.equal(fpsSuffix(30), '30fps');
  assert.equal(fpsSuffix(12.5), '12-5fps');
});

// ── The sound, stretched ────────────────────────────────────────────────────────────────

/** One channel of `n` frames, rising 0, 1, 2 …: a ramp, where a wrong reading shows up as a step. */
const ramp = (n, from = 0) => Float32Array.from({ length: n }, (_, i) => from + i);
/** Everything one stretcher made of `chunks`, as one channel. */
function run(k, chunks, rate = 48_000) {
  const s = stretcher(k);
  const out = [];
  let t = 0;
  for (const chunk of chunks) {
    const piece = s.push([chunk], rate, t);
    t += chunk.length / rate;
    if (piece) out.push(piece);
  }
  return { pieces: out, values: out.flatMap((p) => [...p.data]) };
}

test('half the speed: twice the frames, read between the ones it has', () => {
  const { values } = run(2, [ramp(100)]);
  assert.ok(Math.abs(values.length - 200) <= 2, `${values.length} frames`);
  // A ramp read at half the step stays a ramp of half the step.
  values.forEach((v, i) => assert.ok(Math.abs(v - i / 2) < 1e-4, `frame ${i}: ${v}`));
});

test('chunk after chunk, the frames join without a jump', () => {
  // The same sound in one piece and in four: the same frames out.
  const whole = run(2, [ramp(400)]).values;
  const split = run(2, [ramp(100, 0), ramp(100, 100), ramp(100, 200), ramp(100, 300)]).values;
  assert.ok(Math.abs(whole.length - split.length) <= 2, `${whole.length} vs ${split.length}`);
  split.forEach((v, i) => assert.ok(Math.abs(v - whole[i]) < 1e-3, `frame ${i}: ${v} vs ${whole[i]}`));
  // And no step between the pieces: every frame is half a step on from the one before.
  split.forEach((v, i) => i && assert.ok(Math.abs(v - split[i - 1] - 0.5) < 1e-3, `at ${i}`));
});

test('twice the speed: half the frames, each the average of the two it covers', () => {
  const { values } = run(0.5, [ramp(100)]);
  assert.ok(Math.abs(values.length - 50) <= 2, `${values.length} frames`);
  // The average of frames 0 and 1, then 2 and 3 …: 0.5, 2.5, 4.5 — no aliasing whistle.
  values.forEach((v, i) => assert.ok(Math.abs(v - (2 * i + 0.5)) < 1e-3, `frame ${i}: ${v}`));
  const split = run(0.5, [ramp(50, 0), ramp(50, 50)]).values;
  split.forEach((v, i) => assert.ok(Math.abs(v - (2 * i + 0.5)) < 1e-3, `split frame ${i}: ${v}`));
});

test('every channel is stretched alike, and comes back planar', () => {
  const s = stretcher(2);
  const piece = s.push([ramp(100), ramp(100).map((v) => -v)], 48_000, 0);
  assert.equal(piece.data.length, 2 * piece.frames);
  for (let i = 0; i < piece.frames; i++) assert.ok(Math.abs(piece.data[i] + piece.data[piece.frames + i]) < 1e-6, `frame ${i}`);
});

test('the sound starts where the picture does, and runs on from there', () => {
  const { pieces } = run(2, [ramp(100), ramp(100, 100)], 100);
  // The first chunk comes in at 0 s; the second at 1 s, which stretched is 2 s — but the frames run
  // on without a gap, so its own start follows from the frames made before it.
  assert.equal(pieces[0].timestamp, 0);
  assert.ok(Math.abs(pieces[1].timestamp - pieces[0].frames / 100) < 1e-9, `${pieces[1].timestamp}`);
  // A chunk that starts late starts late: a sound track that begins at 0.5 s stays behind.
  const s = stretcher(2);
  assert.equal(s.push([ramp(10)], 100, 0.5).timestamp, 1);
});

test('a chunk too short to make a frame of waits for the next', () => {
  const s = stretcher(0.5);
  assert.equal(s.push([new Float32Array(1)], 48_000, 0), null);
  assert.equal(s.push([], 48_000, 0), null);
  const piece = s.push([ramp(8, 1)], 48_000, 0);
  assert.ok(piece.frames >= 3, `${piece?.frames}`);
});
