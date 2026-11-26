import { test } from 'node:test';
import assert from 'node:assert/strict';
import { upVector, toScreen, flatAngles, tiltOf, edgeAngle, surfaceOf, smooth, slopePercent, bubbleAt, tenth } from '../../src/tools/level/level.ts';

const near = (a, b, eps = 1e-9, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg ?? ''} ${a} ≠ ${b}`);
const vecNear = (u, v, eps = 1e-9) => u.forEach((x, i) => near(x, v[i], eps, `[${i}]`));

test('up, in the device’s frame, from beta and gamma', () => {
  vecNear(upVector(0, 0), [0, 0, 1]); // flat, screen up
  vecNear(upVector(90, 0), [0, 1, 0]); // upright, top up
  vecNear(upVector(-90, 0), [0, -1, 0]); // upside down
  // Right side down (gamma positive): up leans towards the left of the screen.
  vecNear(upVector(0, 30), [-0.5, 0, Math.sqrt(3) / 2]);
  // Top lifted (beta positive): up leans towards the top.
  vecNear(upVector(30, 0), [0, 0.5, Math.sqrt(3) / 2]);
});

test('turned into the screen’s frame when the page turns with the phone', () => {
  // A quarter turn anticlockwise: the device's right edge is the screen's top.
  vecNear(toScreen([1, 0, 0], 90), [0, 1, 0]);
  vecNear(toScreen([0, 1, 0], 90), [-1, 0, 0]);
  vecNear(toScreen([0, 1, 0], -90), [1, 0, 0]);
  vecNear(toScreen([0, 1, 0], 270), [1, 0, 0]);
  vecNear(toScreen([0.2, 0.3, 0.9], 0), [0.2, 0.3, 0.9]);
});

test('lying flat: the two axes and the whole tilt', () => {
  const level = flatAngles(upVector(0, 0));
  assert.deepEqual([tenth(level.x), tenth(level.y), tenth(level.tilt)], [0, 0, 0]);
  // Top lifted 2°: the top is higher, y is 2.
  const top = flatAngles(upVector(2, 0));
  near(top.y, 2, 1e-9);
  near(top.x, 0, 1e-9);
  near(top.tilt, 2, 1e-9);
  // Right side down 3°: the left is higher, x is −3.
  const side = flatAngles(upVector(0, 3));
  near(side.x, -3, 1e-9);
  near(side.tilt, 3, 1e-9);
  // Both: the whole tilt is more than either.
  const both = flatAngles(upVector(3, 4));
  assert.ok(both.tilt > 4 && both.tilt < 5.1, String(both.tilt));
  near(tiltOf(both.x, both.y), both.tilt, 1e-9);
});

test('on an edge: which edge is down, and the turn from level', () => {
  // Upright on its bottom edge, level.
  assert.deepEqual(edgeAngle(upVector(90, 0)), { down: 0, angle: 0 });
  // Turned 3° anticlockwise on its bottom edge (gamma −90, beta 90 − 3): the right side is higher.
  const r = edgeAngle(upVector(87, -90));
  assert.equal(r.down, 0);
  near(r.angle, 3, 1e-9);
  const l = edgeAngle(upVector(93, -90));
  near(l.angle, -3, 1e-9);
  // On its left edge, its right edge up (a phone held sideways with the page not turned).
  const left = edgeAngle([1, 0.02, 0]);
  assert.equal(left.down, 90);
  near(left.angle, (Math.atan2(1, 0.02) * 180) / Math.PI - 90, 1e-9);
  assert.equal(edgeAngle([-1, 0, 0]).down, 270);
  assert.equal(edgeAngle([0, -1, 0]).down, 180);
  // Turned a quarter anticlockwise into landscape (its right edge up) with the page turned along:
  // it stands on the screen's bottom edge. With the page not turned, on its own left edge.
  assert.equal(edgeAngle(toScreen([1, 0, 0], 90)).down, 0);
  assert.equal(edgeAngle(toScreen([1, 0, 0], 0)).down, 90);
  assert.equal(edgeAngle(toScreen([-1, 0, 0], -90)).down, 0);
});

test('flat or on an edge, with some give between', () => {
  assert.equal(surfaceOf(upVector(10, 0), 'edge'), 'flat');
  assert.equal(surfaceOf(upVector(80, 0), 'flat'), 'edge');
  assert.equal(surfaceOf(upVector(55, 0), 'flat'), 'flat');
  assert.equal(surfaceOf(upVector(55, 0), 'edge'), 'edge');
});

test('smoothing moves part of the way, and settles', () => {
  assert.deepEqual(smooth(null, [1, 2, 3]), [1, 2, 3]);
  vecNear(smooth([0, 0, 0], [1, 1, 1], 0.3), [0.3, 0.3, 0.3]);
  let v = [0, 0, 1];
  for (let i = 0; i < 60; i++) v = smooth(v, [0.1, 0.2, 0.9]);
  vecNear(v, [0.1, 0.2, 0.9], 1e-8);
});

test('slope in percent, the bubble kept in its circle, a tenth without −0.0', () => {
  near(slopePercent(45), 100, 1e-9);
  near(slopePercent(-45), 100, 1e-9);
  near(slopePercent(1), 1.7455, 1e-4);
  assert.deepEqual(bubbleAt(5, 0, 10), { x: 0.5, y: 0 });
  const out = bubbleAt(30, 40, 10);
  near(Math.hypot(out.x, out.y), 1, 1e-12);
  near(out.x, 0.6, 1e-12);
  assert.equal(Object.is(tenth(-0.04), -0), false);
  assert.equal(tenth(-0.04), 0);
  assert.equal(tenth(1.25), 1.3);
  assert.equal(tenth(-2.04), -2);
});
