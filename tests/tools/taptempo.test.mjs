// F-307 Tap tempo: what the taps say (tuner/metronome.ts, shared with F-305's own Tap): the tempo from
// the last eight gaps, a missed or doubled tap left out, how sure the average is, how steady the taps.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tap, readTaps, steadiness, TAPS, TAPS_READ, TAP_RESET, OUTLIER } from '../../src/tools/tuner/metronome.ts';

/** Taps `gap` seconds apart, starting at `from`, each moved by the matching `wobble` (s). */
const even = (n, gap, from = 10, wobble = []) => Array.from({ length: n }, (_, i) => from + i * gap + (wobble[i] ?? 0));
const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);

test('tap tempo keeps nine taps (eight gaps); the metronome keeps four', () => {
  assert.equal(TAPS_READ, 9);
  assert.equal(TAPS, 4);
  let read = [];
  let metro = [];
  for (const t of even(12, 0.5)) {
    read = tap(read, t, TAPS_READ);
    metro = tap(metro, t);
  }
  assert.equal(read.length, 9);
  assert.equal(metro.length, 4);
  assert.deepEqual(read, even(12, 0.5).slice(-9));
});

test('a pause of two seconds starts over; a tap at or before the last starts over too', () => {
  const taps = even(5, 0.5);
  assert.deepEqual(tap(taps, taps.at(-1) + TAP_RESET + 0.001, TAPS_READ), [taps.at(-1) + TAP_RESET + 0.001]);
  assert.equal(tap(taps, taps.at(-1) + TAP_RESET, TAPS_READ).length, 6, 'two seconds on the dot still counts');
  assert.deepEqual(tap(taps, taps.at(-1), TAPS_READ), [taps.at(-1)]);
});

test('nothing to read before the second tap', () => {
  assert.equal(readTaps([]), null);
  assert.equal(readTaps([3]), null);
});

test('one gap: a tempo, but nothing yet on how sure or how steady', () => {
  const r = readTaps([10, 10.5]);
  close(r.bpm, 120);
  assert.equal(r.error, null);
  assert.equal(r.jitter, null);
  assert.equal(r.used, 1);
  assert.equal(r.dropped, 0);
  assert.equal(steadiness(r), null);
});

test('even taps: the exact tempo, no error, steady', () => {
  const r = readTaps(even(9, 60 / 128));
  close(r.bpm, 128, 1e-9);
  close(r.error, 0, 1e-6);
  close(r.jitter, 0, 1e-6);
  assert.equal(r.used, 8);
  assert.equal(r.dropped, 0);
  assert.equal(steadiness(r), 'steady');
});

test('the average is of the gaps, not of the tempos: 0.5 s and 0.6 s give 109.09…', () => {
  const r = readTaps([0, 0.5, 1.1]);
  close(r.bpm, 60 / 0.55);
  assert.equal(r.used, 2);
  // The standard error: the gaps' standard deviation over the mean, over √2, in BPM.
  const sd = Math.sqrt(((0.5 - 0.55) ** 2 + (0.6 - 0.55) ** 2) / 1);
  close(r.error, (r.bpm * (sd / 0.55)) / Math.SQRT2);
  close(r.jitter, sd * 1000);
});

test('a missed tap (a gap twice as long) is left out', () => {
  const taps = [0, 0.5, 1, 1.5, 2.5, 3, 3.5];
  const r = readTaps(taps);
  close(r.bpm, 120);
  assert.equal(r.used, 5);
  assert.equal(r.dropped, 1);
  assert.equal(steadiness(r), 'steady');
});

test('a doubled tap (two short gaps) is left out: both halves', () => {
  const r = readTaps([0, 0.5, 1, 1.2, 1.5, 2, 2.5]);
  assert.equal(r.dropped, 2, 'the 0.2 s and 0.3 s gaps');
  close(r.bpm, 120);
});

test('the yardstick is the lower middle gap; within a quarter of it counts', () => {
  assert.equal(OUTLIER, 0.25);
  // Gaps 0.4, 0.5, 0.5, 0.62: the middle is 0.5; 0.4 and 0.62 lie within 25 % of it.
  const r = readTaps([0, 0.4, 0.9, 1.4, 2.02]);
  assert.equal(r.dropped, 0);
  // Gaps 0.5, 0.5, 0.63: 0.63 is 26 % off.
  assert.equal(readTaps([0, 0.5, 1, 1.63]).dropped, 1);
  // With two gaps neither can be told to be the odd one: both count.
  assert.equal(readTaps([0, 0.5, 1.5]).dropped, 0);
});

test('steadiness: the wander against the beat, within 3 % steady, within 7 % fair', () => {
  const at = (spread) => {
    // Gaps alternating ±d around 0.5 s: their standard deviation is about d.
    const d = spread * 0.5;
    const gaps = Array.from({ length: 8 }, (_, i) => 0.5 + (i % 2 ? d : -d));
    const taps = [0];
    for (const g of gaps) taps.push(taps.at(-1) + g);
    return steadiness(readTaps(taps));
  };
  assert.equal(at(0.01), 'steady');
  assert.equal(at(0.025), 'steady');
  assert.equal(at(0.05), 'fair');
  assert.equal(at(0.1), 'uneven');
});

test('the error shrinks as the taps go on', () => {
  const wobble = [0, 0.012, -0.008, 0.01, -0.012, 0.006, -0.01, 0.008, 0];
  const few = readTaps(even(4, 0.5, 0, wobble));
  const many = readTaps(even(9, 0.5, 0, wobble));
  assert.ok(many.error < few.error, `${many.error} < ${few.error}`);
  assert.ok(Math.abs(many.bpm - 120) < 1);
});
