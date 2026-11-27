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
  keysNear,
  frameAt,
  lastFrame,
  headAt,
  playUntil,
  startAt,
  endAt,
  cleanAt,
  cleanNear,
  planCut,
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

test('the key frame at or before a time, and the two either side, the nearer first', () => {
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
  assert.deepEqual(keysNear(keys, 3.2), [4, 2]);
  assert.deepEqual(keysNear(keys, 2.8), [2, 4]);
  // A tie keeps what was chosen: the earlier one.
  assert.deepEqual(keysNear(keys, 3), [2, 4]);
  assert.deepEqual(keysNear(keys, 4), [4]);
  assert.deepEqual(keysNear(keys, 9), [8]);
});

test('the playhead sits on a frame, inside the video', () => {
  const f = 1 / 25;
  assert.equal(frameAt(3.03, f), 3);
  assert.equal(frameAt(3.04, f), 3.04);
  assert.equal(frameAt(3.0399999, f), 3.04, 'float noise is that frame');
  assert.equal(frameAt(-1, f), 0);
  assert.equal(lastFrame(10, f), 9.96);
  assert.equal(headAt(12, 10, f), 9.96);
  assert.equal(headAt(5.01, 10, f), 5);
  // 30 a second: on the grid of 1/30.
  assert.equal(frameAt(1.05, 1 / 30), 1.0333);
});

test('Play stops at the end edge when it starts inside the part kept, and plays on elsewhere', () => {
  const f = 1 / 25;
  const span = { start: 2, end: 4 };
  assert.equal(playUntil(span, 2, f), 4);
  assert.equal(playUntil(span, 3.2, f), 4);
  // On the last frame kept, or after it, or before the start: on.
  assert.equal(playUntil(span, 3.96, f), null);
  assert.equal(playUntil(span, 4, f), null);
  assert.equal(playUntil(span, 1, f), null);
});

test('Set start and Set end put an edge at the playhead, the other one following when it has to', () => {
  const f = 1 / 25;
  const lim = { frame: f };
  // The start on the frame shown, the end after it (that frame is the last one kept).
  assert.deepEqual(startAt({ start: 0, end: 10 }, 3.2, 10, lim), { start: 3.2, end: 10 });
  assert.deepEqual(endAt({ start: 0, end: 10 }, 7.48, 10, lim), { start: 0, end: 7.52 });
  // The last frame: the very end.
  assert.deepEqual(endAt({ start: 0, end: 5 }, 9.96, 10, lim), { start: 0, end: 10 });
  // Past the end: the end comes along, as long as the part was.
  assert.deepEqual(startAt({ start: 1, end: 3 }, 6, 10, lim), { start: 6, end: 8 });
  assert.deepEqual(startAt({ start: 1, end: 3 }, 9.96, 10, lim), { start: 9.9, end: 10 }, 'the shortest part at the very end');
  // Before the start: the start comes along.
  assert.deepEqual(endAt({ start: 6, end: 8 }, 2, 10, lim), { start: 0.04, end: 2.04 });
  // A GIF's 30 s: the other edge stays within them.
  assert.deepEqual(startAt({ start: 0, end: 40 }, 5, 60, { frame: f, max: 30 }), { start: 5, end: 35 });
  assert.deepEqual(endAt({ start: 0, end: 5 }, 44.96, 60, { frame: f, max: 30 }), { start: 15, end: 45 });
});

// video-hd.mp4's packets (tests/fixtures/make-video.mjs: 25 a second, a key frame every 2 s, B-frames
// in a pyramid, as x264 writes them), from 6.92 s to 8.60 s in the order they're decoded (ffprobe).
const HD = [6.92, 7.04, 7, 7.12, 7.08, 7.2, 7.16, 7.28, 7.24, 7.36, 7.32, 7.44, 7.4, 7.52, 7.48, 7.6, 7.56, 7.64, 7.72, 7.68, 7.8, 7.76, 7.88, 7.84, 7.96, 7.92, 8, 8.08, 8.04, 8.12, 8.2, 8.16, 8.28, 8.24, 8.36, 8.32, 8.44, 8.4, 8.52, 8.48, 8.6];
// …and its first 20, from the key frame at 0.
const HD0 = [0, 0.08, 0.04, 0.16, 0.12, 0.2, 0.36, 0.28, 0.24, 0.32, 0.44, 0.4, 0.56, 0.48, 0.52, 0.6, 0.68, 0.64, 0.76, 0.72];

test('a copy ends cleanly only where no frame shown before it is decoded after one shown from it on', () => {
  // 7.48 is decoded after 7.52: ending at 7.52 would lose 7.48, or need 7.52 shown past the end.
  assert.equal(cleanAt(HD, 7.52), false);
  assert.equal(cleanAt(HD, 7.48), true);
  assert.equal(cleanAt(HD, 7.56), true);
  assert.equal(cleanAt(HD, 7.6), false);
  // Right before a key frame (a closed group of pictures): always.
  assert.equal(cleanAt(HD, 8), true);
  assert.equal(cleanAt(HD0, 0.12), true);
  assert.equal(cleanAt(HD0, 0.08), false);
  // No B-frames (VP9, most phones' H.264): every frame.
  const plain = [0, 0.04, 0.08, 0.12, 0.16];
  assert.ok([0.04, 0.08, 0.12].every((t) => cleanAt(plain, t)));
  // The nearest clean end; a tie goes to the later one, which keeps what was chosen.
  assert.equal(cleanNear(HD, 7.52, 0.5, 10), 7.56);
  assert.equal(cleanNear(HD, 7.48, 0.5, 10), 7.48);
  assert.equal(cleanNear(HD, 9.9, 0.5, 10), 10, 'the very end is clean');
  assert.equal(cleanNear(HD, 10, 0.5, 10), 10);
});

test('copy when the start is on a key frame and both edges are clean; otherwise encode, offering the nearest part that copies', () => {
  const f = 1 / 25;
  const keys = [0, 2, 4, 6, 8];
  const p = { keys, start: [2, 2.08, 2.04, 2.16, 2.12, 2.2, 4, 4.08, 4.04], end: HD };
  // On a key frame, ending right before one: a copy.
  let plan = planCut({ start: 2, end: 8 }, p, 10, f);
  assert.equal(plan.copies, true);
  assert.deepEqual(plan.span, { start: 2, end: 8 });
  assert.equal(plan.snap, null);
  // Within half a frame of a key frame counts as on it: the copy starts on the key frame's own time.
  plan = planCut({ start: 2.01, end: 8 }, p, 10, f);
  assert.equal(plan.copies, true);
  assert.equal(plan.span.start, 2);
  // Between key frames: encoded from that very frame; the snap moves the start (a tie: the earlier).
  plan = planCut({ start: 3, end: 7.56 }, p, 10, f);
  assert.equal(plan.copies, false);
  assert.deepEqual(plan.span, { start: 3, end: 7.56 }, 'what the file holds is what was chosen');
  assert.deepEqual(plan.snap, { start: 2, end: 7.56 });
  assert.deepEqual(plan.moves, { start: true, end: false });
  // The nearer key frame, after the start.
  assert.deepEqual(planCut({ start: 3.5, end: 7.56 }, p, 10, f).snap, { start: 4, end: 7.56 });
  // On a key frame but the end isn't clean: the snap moves the end only.
  plan = planCut({ start: 2, end: 7.52 }, p, 10, f);
  assert.equal(plan.copies, false);
  assert.deepEqual(plan.snap, { start: 2, end: 7.56 });
  assert.deepEqual(plan.moves, { start: false, end: true });
  // Both.
  plan = planCut({ start: 3, end: 7.52 }, p, 10, f);
  assert.deepEqual(plan.snap, { start: 2, end: 7.56 });
  assert.deepEqual(plan.moves, { start: true, end: true });
  // The whole video copies.
  assert.equal(planCut({ start: 0, end: 10 }, { keys, start: HD0, end: HD }, 10, f).copies, true);
  // A key frame after the start that would leave no part: the one before.
  assert.deepEqual(planCut({ start: 3.9, end: 4.04 }, { keys, start: p.start, end: [4, 4.08, 4.04, 4.12] }, 10, f).snap, { start: 2, end: 4.04 });
  // An open group of pictures: a frame decoded after the key frame is shown before it, so a copy
  // from there would take frames from before the start.
  assert.equal(planCut({ start: 4, end: 8 }, { keys, start: [2, 2.04, 4, 3.96, 4.04], end: HD }, 10, f).copies, false);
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
