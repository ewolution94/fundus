import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatTime,
  formatLength,
  parseTime,
  snap,
  setEdge,
  frameStep,
  isTrimmed,
  spanKey,
  whole,
  opening,
  keyBefore,
  realSpan,
  containerFor,
  containerName,
  codecName,
  formatRate,
  even,
} from '../../src/tools/trim/trim.ts';

test('times as m:ss.cc, with the setting’s mark, hours when there are some', () => {
  assert.equal(formatTime(0), '0:00.00');
  assert.equal(formatTime(3.04), '0:03.04');
  assert.equal(formatTime(65.5, 'comma'), '1:05,50');
  assert.equal(formatTime(3723.456), '1:02:03.46');
  assert.equal(formatTime(-1), '0:00.00');
  assert.equal(formatTime(NaN), '0:00.00');
  // 59.996 rounds up into the next minute, not to 0:60.00.
  assert.equal(formatTime(59.996), '1:00.00');
});

test('lengths as people read them', () => {
  assert.equal(formatLength(4.5), '4.5 s');
  assert.equal(formatLength(10, 'comma'), '10,0 s');
  assert.equal(formatLength(125), '2:05');
  assert.equal(formatLength(3723), '1:02:03');
});

test('typed times: seconds, m:ss, h:mm:ss, either mark', () => {
  assert.equal(parseTime('3'), 3);
  assert.equal(parseTime('7.5'), 7.5);
  assert.equal(parseTime('0:03,25'), 3.25);
  assert.equal(parseTime('1:05.3'), 65.3);
  assert.equal(parseTime('1:02:03'), 3723);
  assert.ok(Number.isNaN(parseTime('1:75')));
  assert.ok(Number.isNaN(parseTime('soon')));
});

test('an edge lands on a hundredth, or on a frame', () => {
  assert.equal(snap(3.14159), 3.14);
  assert.equal(snap(3.03, 1 / 25), 3.04);
  assert.equal(snap(1.01, 1 / 30), 1);
});

test('the edges keep their order, the shortest part, and the longest', () => {
  const span = { start: 2, end: 8 };
  assert.deepEqual(setEdge(span, 'start', 3.333, 10), { start: 3.33, end: 8 });
  assert.deepEqual(setEdge(span, 'start', -4, 10), { start: 0, end: 8 });
  assert.deepEqual(setEdge(span, 'start', 9, 10), { start: 7.9, end: 8 }, 'a tenth before the end at most');
  assert.deepEqual(setEdge(span, 'end', 1, 10), { start: 2, end: 2.1 });
  assert.deepEqual(setEdge(span, 'end', 12, 10), { start: 2, end: 10 });
  // Within half a hundredth of the end it is the very end (10.004 is no time anyone types).
  assert.deepEqual(setEdge(span, 'end', 10, 10.004), { start: 2, end: 10.004 });
  assert.deepEqual(setEdge(span, 'end', 9.99, 10.004), { start: 2, end: 9.99 });
  // A GIF's 30 s: the edge stops there.
  assert.deepEqual(setEdge({ start: 0, end: 5 }, 'end', 45, 60, { max: 30 }), { start: 0, end: 30 });
  assert.deepEqual(setEdge({ start: 20, end: 50 }, 'start', 5, 60, { max: 30 }), { start: 20, end: 50 });
  assert.deepEqual(setEdge({ start: 20, end: 40 }, 'start', 5, 60, { max: 30 }), { start: 10, end: 40 });
  // On the frame grid.
  assert.deepEqual(setEdge(span, 'start', 3.03, 10, { frame: 1 / 25 }), { start: 3.04, end: 8 });
  assert.equal(setEdge(span, 'start', NaN, 10), span);
});

test('a frame step goes to the next frame that way', () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a}, expected ${b}`);
  near(frameStep(3, 1, 1 / 25), 3.04);
  near(frameStep(3, -1, 1 / 25), 2.96);
  // Between two frames: the next one that way.
  near(frameStep(0.5, 1, 1 / 25), 0.52);
  near(frameStep(0.5, -1, 1 / 25), 0.48);
  near(frameStep(3.01, -1, 1 / 25), 3);
  near(frameStep(1, 1, 1 / 30), 31 / 30);
  near(frameStep(1, 2, 1 / 30), 32 / 30);
});

test('trimmed or whole, and the key a result is made for', () => {
  assert.equal(isTrimmed(whole(10), 10), false);
  assert.equal(isTrimmed({ start: 0, end: 9.5 }, 10), true);
  assert.equal(spanKey({ start: 1, end: 2.5 }), '1.000-2.500');
  assert.deepEqual(opening(12, 5), { start: 0, end: 5 });
  assert.deepEqual(opening(3, 5), { start: 0, end: 3 });
  assert.deepEqual(opening(3), { start: 0, end: 3 });
});

test('a fast cut starts on the key frame at or before the start', () => {
  const keys = [0, 2, 4, 6, 8];
  assert.equal(keyBefore(keys, 3), 2);
  assert.equal(keyBefore(keys, 4), 4);
  assert.equal(keyBefore(keys, 3.99), 2);
  // Float noise on a key frame's time is that key frame.
  assert.equal(keyBefore(keys, 3.9999999), 4);
  assert.equal(keyBefore(keys, 9.5), 8);
  assert.equal(keyBefore(keys, 0), 0);
  assert.equal(keyBefore([], 3), 0);
  // A first key frame a little late (edited files): never after the start.
  assert.equal(keyBefore([0.5, 2.5], 0.2), 0.2);
  assert.deepEqual(realSpan({ start: 3, end: 7.5 }, keys, 'fast'), { start: 2, end: 7.5 });
  assert.deepEqual(realSpan({ start: 3, end: 7.5 }, keys, 'exact'), { start: 3, end: 7.5 });
});

test('WebM stays WebM; MP4, MOV and the rest come out as MP4', () => {
  assert.equal(containerFor('WebM'), 'webm');
  assert.equal(containerFor('Matroska'), 'webm');
  assert.equal(containerFor('MP4'), 'mp4');
  assert.equal(containerFor('QuickTime File Format'), 'mp4');
  assert.equal(containerFor('', 'clip.webm'), 'webm');
});

test('names people know', () => {
  assert.equal(containerName('QuickTime File Format', 'IMG_0001.MOV'), 'MOV');
  assert.equal(containerName('MP4', 'a.mp4'), 'MP4');
  assert.equal(containerName('MP4', 'a.m4v'), 'M4V');
  assert.equal(containerName('WebM'), 'WebM');
  assert.equal(codecName('avc'), 'H.264');
  assert.equal(codecName('hevc'), 'HEVC');
  assert.equal(codecName('pcm-s16'), 'PCM');
  assert.equal(codecName(null), '');
  assert.equal(formatRate(1_930_000, 'point'), '1.9 Mb/s');
  assert.equal(formatRate(648_000, 'comma'), '648 kb/s');
  assert.equal(even(853.3), 854);
  assert.equal(even(1), 2);
});
