import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_FPS, MIN_BPS, SOUND_BPS, bpsFor, firstMoment, lands, openingSpeed, plan, retimer, slowAt, slower, slowestSmooth, slowSuffix, smooth } from '../../src/tools/fps/slow.ts';

const near = (a, b, by, what = '') => assert.ok(Math.abs(a - b) <= by, `${what}: ${a}, not ${b}`);

test('a video opens at the slowest speed that still shows 24 pictures a second', () => {
  assert.equal(openingSpeed(60), 2);
  assert.equal(openingSpeed(59.94), 2);
  assert.equal(openingSpeed(120), 4);
  assert.equal(openingSpeed(240), 8);
  assert.equal(openingSpeed(50), 2, '25 is a film’s rate too');
  assert.equal(openingSpeed(47.952), 2, '23.976 is what many films have');
  // Too few for any: half speed, and the tool says it stutters.
  assert.equal(slowestSmooth(30), null);
  assert.equal(openingSpeed(30), 2);
  assert.ok(smooth(240, 2) && smooth(240, 8) && !smooth(60, 4) && !smooth(25, 2));
});

test('where a moment lands: all of it slower, or only what lies inside', () => {
  assert.equal(lands(3, 4, null), 12);
  const span = { start: 2, end: 3 };
  assert.equal(lands(1, 4, span), 1, 'before it, as it was');
  assert.equal(lands(2, 4, span), 2);
  assert.equal(lands(2.5, 4, span), 4, 'half way in: two seconds later');
  assert.equal(lands(3, 4, span), 6);
  assert.equal(lands(5, 4, span), 8, 'after it, three seconds later');
  assert.ok(!slowAt(1.99, span) && slowAt(2, span) && slowAt(2.99, span) && !slowAt(3, span));
  // An edge on a frame, a float's breadth off: the frame that starts there is on its own side.
  assert.ok(slowAt(1.9999, span) && !slowAt(2.9999, span));
  assert.ok(slowAt(99, null));
});

test('the first moment is in the middle, on the frames, three seconds at most', () => {
  assert.deepEqual(firstMoment(6, 1 / 50), { start: 2, end: 4 });
  const long = firstMoment(60, 1 / 25);
  near(long.end - long.start, 3, 0.05, 'seconds');
  near((long.start + long.end) / 2, 30, 0.05, 'the middle');
  const blink = firstMoment(0.5, 1 / 60);
  assert.ok(blink.start > 0 && blink.end < 0.5 && blink.end > blink.start);
});

/** Every frame of a video of `fps` and `seconds`, re-timed; the ones that go left out. */
function frames(fps, seconds, k, span = null) {
  const move = retimer({ k, span, fps });
  return Array.from({ length: Math.round(fps * seconds) }, (_, i) => move(i / fps, 1 / fps)).filter(Boolean);
}

test('no frame goes and none is added: each shows for longer', () => {
  const out = frames(60, 2, 2);
  assert.equal(out.length, 120);
  out.forEach((f, i) => (near(f.t, i / 30, 1e-9, `frame ${i}`), near(f.length, 1 / 30, 1e-9, 'its length')));
  assert.equal(frames(240, 1, 8).length, 240, '240 fps at an eighth: 30 a second, all of them');
  assert.equal(frames(240, 1, 4).length, 240, 'at a quarter: 60 a second, all of them');
  assert.equal(frames(60.02, 2, 2, { start: 0.5, end: 1 }).length, 120, 'a phone’s 60 is 60');
});

test('what would run faster than 60 a second is thinned to it', () => {
  const half = frames(240, 1, 2);
  assert.equal(half.length, 120, '120 a second over two seconds, down to 60');
  half.forEach((f, i) => near(f.t, i / MAX_FPS, 1e-9, `frame ${i}`));
  // Around a moment the rest of a 240 fps video would stay at 240.
  const out = frames(240, 3, 8, { start: 1, end: 2 });
  assert.equal(out.filter((f) => f.t < 1 - 1e-6).length, 60, 'before the moment');
  assert.equal(out.filter((f) => f.t >= 1 - 1e-6 && f.t < 9 - 1e-6).length, 240, 'in it, every one');
  near(out.filter((f) => f.t >= 9 - 1e-6).length, 60, 1, 'after it');
});

test('around a moment, the frames follow on without a hole or an overlap', () => {
  const out = frames(60, 3, 4, { start: 1, end: 2 });
  assert.equal(out.length, 180);
  for (let i = 1; i < out.length; i++) near(out[i - 1].t + out[i - 1].length, out[i].t, 1e-6, `after frame ${i - 1}`);
  near(out.at(-1).t + out.at(-1).length, 6, 1e-6, 'the end');
});

test('the plan: how long it runs, at what bitrate, about how big', () => {
  const src = { fps: 60, duration: 10, bps: 8e6, sound: true };
  const all = plan(src, 2, null);
  assert.equal(all.duration, 20);
  assert.equal(all.bps, 4e6, 'the same frames over twice the time');
  assert.equal(all.bytes, Math.round(((4e6 + SOUND_BPS) * 20) / 8 * 1.03));
  const one = plan(src, 4, { start: 2, end: 3 });
  assert.equal(one.duration, 13);
  assert.equal(one.bps, 8e6, 'the rest runs as before and takes what it took');
  assert.equal(bpsFor(8e6, 240, 2, true), Math.round(4e6 * Math.pow(0.5, 0.75)), 'thinned: each frame left costs a little more');
  assert.equal(bpsFor(100, 60, 8, true), MIN_BPS);
  assert.equal(bpsFor(200e6, 60, 2, true), 40e6);
  assert.ok(bpsFor(0, 60, 2, true) > MIN_BPS, 'a video that doesn’t say its bitrate');
  assert.equal(slowSuffix(4), 'slow-4x');
});

// ── The sound, slowed ───────────────────────────────────────────────────────────────────

/** One channel of `n` frames, rising 0, 1, 2 …: a ramp, where a wrong reading shows up as a step. */
const ramp = (n, from = 0) => Float32Array.from({ length: n }, (_, i) => from + i);
/** Everything made of `chunks`, as one channel. */
function run(k, span, chunks, rate = 100) {
  const s = slower(k, span);
  const pieces = [];
  let t = 0;
  for (const chunk of chunks) {
    const piece = s.push([chunk], rate, t);
    t += chunk.length / rate;
    if (piece) pieces.push(piece);
  }
  return { pieces, values: pieces.flatMap((p) => [...p.data]) };
}

test('half the speed: twice the frames, read between the ones it has', () => {
  const { values } = run(2, null, [ramp(100)]);
  near(values.length, 200, 2, 'frames');
  values.forEach((v, i) => near(v, i / 2, 1e-4, `frame ${i}`));
});

test('chunk after chunk, the frames join without a jump', () => {
  for (const k of [2, 4, 8]) {
    const { values, pieces } = run(k, null, [ramp(100, 0), ramp(1, 100), ramp(99, 101), ramp(200, 200)]);
    near(values.length, 400 * k, k, 'frames');
    values.forEach((v, i) => near(v, i / k, 1e-3, `frame ${i} at ${k}×`));
    let frames = 0;
    for (const p of pieces) {
      near(p.timestamp, frames / 100, 1e-9, 'a piece starts where the last one ended');
      frames += p.frames;
    }
  }
});

test('one moment: as it was before and after, slower inside, no jump at its edges', () => {
  // 100 frames a second, a second slowed four times: 100 + 400 + 100 frames.
  const { values } = run(4, { start: 1, end: 2 }, [ramp(130), ramp(130, 130), ramp(40, 260)]);
  near(values.length, 600, 2, 'frames');
  for (let i = 0; i < 100; i++) assert.equal(values[i], i, `before, frame ${i}`);
  for (let i = 0; i < 400; i++) near(values[100 + i], 100 + i / 4, 1e-3, `inside, frame ${i}`);
  for (let i = 0; i < 98; i++) assert.equal(values[500 + i], 200 + i, `after, frame ${i}`);
});

test('every channel is slowed alike, and comes back planar', () => {
  const piece = slower(2, null).push([ramp(100), ramp(100).map((v) => -v)], 48_000, 0);
  assert.equal(piece.data.length, 2 * piece.frames);
  for (let i = 0; i < piece.frames; i++) near(piece.data[i] + piece.data[piece.frames + i], 0, 1e-6, `frame ${i}`);
});

test('sound that starts late starts late in the result too', () => {
  assert.equal(slower(2, null).push([ramp(10)], 100, 0.5).timestamp, 1);
  assert.equal(slower(4, { start: 1, end: 2 }).push([ramp(10)], 100, 0.5).timestamp, 0.5, 'before the moment');
  assert.equal(slower(4, { start: 1, end: 2 }).push([ramp(10)], 100, 1.5).timestamp, 3, 'inside it');
});

test('a chunk too short to make a frame of waits for the next', () => {
  const s = slower(2, null);
  assert.equal(s.push([], 48_000, 0), null);
  assert.equal(s.push([new Float32Array(1)], 48_000, 0), null);
  assert.equal(s.push([ramp(8, 1)], 48_000, 0).data[2], 1);
});
