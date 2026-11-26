import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workSize, levels, stamps, strokeBox, bbox, distance, outline, edgeWidth, hex, brushRadius, resultType, SUFFIX } from '../../src/tools/cutout/cutout.ts';

test('a photo within the cap keeps its size; a bigger one is fitted into 4096 px', () => {
  assert.deepEqual(workSize(4032, 3024), { width: 4032, height: 3024, scaled: false });
  assert.deepEqual(workSize(5000, 2800), { width: 4096, height: 2294, scaled: true });
  assert.deepEqual(workSize(3000, 8000), { width: 1536, height: 4096, scaled: true });
});

test('the mask is stretched by its own range, clipped a little at both ends', () => {
  const m = new Float32Array([0.2, 0.2 + 0.6 * 0.02, 0.5, 0.8 - 0.6 * 0.02, 0.8]);
  const a = levels(m);
  assert.equal(a[0], 0, 'the darkest is clear');
  assert.equal(a[1], 0, 'near the darkest is clear too');
  assert.ok(Math.abs(a[2] - 127.5) <= 1, 'the middle stays half');
  assert.equal(a[3], 255, 'near the lightest is solid');
  assert.equal(a[4], 255);
  // A flat mask (nothing found) is all clear, not a division by zero.
  assert.deepEqual([...levels(new Float32Array([0.4, 0.4, 0.4]))], [0, 0, 0]);
});

test('a brush of 40 px on screen over a photo shown at a quarter of its width is 80 px in it', () => {
  assert.equal(brushRadius(40, 4000, 1000), 80);
  assert.equal(brushRadius(10, 100, 1000), 1, 'never under a pixel');
});

test('a stroke is dabbed a quarter radius apart, with no gap between its points', () => {
  const s = stamps([0, 0, 10, 0, 10, 10], 8);
  // From (0,0): 5 dabs to (10,0), 5 more to (10,10), each 2 px apart.
  assert.equal(s.length / 2, 11);
  for (let i = 2; i < s.length; i += 2) assert.ok(Math.hypot(s[i] - s[i - 2], s[i + 1] - s[i - 1]) <= 2 + 1e-9);
  assert.deepEqual(s.slice(-2), [10, 10]);
  assert.deepEqual(stamps([5, 5], 4), [5, 5], 'a tap is one dab');
});

test("a stroke's box is padded by its radius and kept inside the photo", () => {
  assert.deepEqual(strokeBox({ mode: 'keep', r: 10, points: [50, 50, 80, 60] }, 200, 100), { x: 39, y: 39, w: 52, h: 32 });
  assert.deepEqual(strokeBox({ mode: 'remove', r: 10, points: [2, 2] }, 200, 100), { x: 0, y: 0, w: 13, h: 13 });
  assert.equal(strokeBox({ mode: 'remove', r: 10, points: [] }, 200, 100), null);
});

test('the subject’s box holds every pixel at half or more', () => {
  const w = 6;
  const a = new Uint8Array(w * 4);
  a[1 * w + 2] = 255;
  a[2 * w + 4] = 200;
  a[3 * w + 0] = 100;
  assert.deepEqual(bbox(a, w, 4), { x: 2, y: 1, w: 3, h: 2 });
  assert.equal(bbox(new Uint8Array(12), 4, 3), null);
});

test('distances are exact and Euclidean', () => {
  const w = 7;
  const h = 5;
  const a = new Uint8Array(w * h);
  a[2 * w + 3] = 255;
  const d = distance(a, w, h);
  assert.equal(d[2 * w + 3], 0);
  assert.equal(d[2 * w + 6], 3);
  assert.ok(Math.abs(d[0] - Math.hypot(3, 2)) < 1e-9);
  assert.ok(Math.abs(d[4 * w + 5] - Math.hypot(2, 2)) < 1e-9);
  assert.ok(distance(new Uint8Array(4), 2, 2).every((v) => v === Infinity), 'nothing to be near');
});

test('the sticker edge is solid within its width, round, and soft at the rim only', () => {
  const w = 41;
  const a = new Uint8Array(w * w);
  a[20 * w + 20] = 255;
  const o = outline(a, w, w, 10);
  assert.equal(o[20 * w + 20], 255, 'under the subject');
  assert.equal(o[20 * w + 29], 255, '9 px away: inside');
  assert.equal(o[20 * w + 31], 0, '11 px away: outside');
  assert.equal(o[20 * w + 30], 128, 'its rim, half');
  // Round, not square: the corner of the 20 px box is outside.
  assert.equal(o[(20 + 9) * w + 20 + 9], 0);
  assert.equal(o[(20 + 6) * w + 20 + 6], 255);
  const values = new Set(o);
  assert.ok([...values].every((v) => v === 0 || v === 255 || o.filter((x) => x === v).length < 120), 'few soft pixels');
});

test('the edge is 3 % of the subject’s longer side, at least 4 px', () => {
  assert.equal(edgeWidth(1000, 400), 30);
  assert.equal(edgeWidth(50, 80), 4);
});

test('a colour reads as #rrggbb', () => {
  assert.equal(hex('#FFAA00'), '#ffaa00');
  assert.equal(hex('ffaa00'), '#ffaa00');
  assert.equal(hex('#fa0'), null);
  assert.equal(hex('red'), null);
});

test('only the colour result follows the photo format; the others stay PNG', () => {
  assert.equal(resultType('transparent', 'image/jpeg'), 'image/png');
  assert.equal(resultType('sticker', 'image/webp'), 'image/png');
  assert.equal(resultType('colour', 'image/jpeg'), 'image/jpeg');
  assert.deepEqual(SUFFIX, { transparent: 'cutout', colour: 'cutout', sticker: 'sticker' });
});
