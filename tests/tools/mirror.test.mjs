import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zoomPlan, stillSize, zoomLabel } from '../../src/tools/mirror/mirror.ts';
import { problemOf } from '../../src/tools/mirror/camera.ts';

test('a camera that can’t zoom: all of it on the screen', () => {
  assert.deepEqual(zoomPlan(null, 1), { track: null, css: 1 });
  assert.deepEqual(zoomPlan(null, 2.5), { track: null, css: 2.5 });
  assert.deepEqual(zoomPlan({ min: 1, max: 1 }, 2), { track: null, css: 2 });
});

test('a camera that zooms does it first, the screen the rest', () => {
  assert.deepEqual(zoomPlan({ min: 1, max: 4 }, 2), { track: 2, css: 1 });
  assert.deepEqual(zoomPlan({ min: 1, max: 2 }, 3), { track: 2, css: 1.5 });
  assert.deepEqual(zoomPlan({ min: 1, max: 8, step: 0.5 }, 1.3), { track: 1.5, css: 0.867 });
  // A camera whose zoom starts above 1 counts from there.
  assert.deepEqual(zoomPlan({ min: 2, max: 10 }, 1.5), { track: 3, css: 1 });
});

test('the zoom stays from 1× to 3×', () => {
  assert.deepEqual(zoomPlan(null, 9), { track: null, css: 3 });
  assert.deepEqual(zoomPlan(null, 0.2), { track: null, css: 1 });
  assert.deepEqual(zoomPlan(null, NaN), { track: null, css: 1 });
});

test('a still is the frame’s size, at most 1,920 on its long side', () => {
  assert.deepEqual(stillSize(1280, 720), { width: 1280, height: 720 });
  assert.deepEqual(stillSize(3840, 2160), { width: 1920, height: 1080 });
  assert.deepEqual(stillSize(1080, 1920, 960), { width: 540, height: 960 });
  assert.deepEqual(stillSize(0, 720), { width: 0, height: 0 });
});

test('zoom words, and why a camera didn’t start', () => {
  assert.equal(zoomLabel(1), '1.0×');
  assert.equal(zoomLabel(2.25, 'comma'), '2,3×');
  assert.equal(problemOf({ name: 'NotAllowedError' }), 'denied');
  assert.equal(problemOf({ name: 'NotFoundError' }), 'none');
  assert.equal(problemOf({ name: 'OverconstrainedError' }), 'none');
  assert.equal(problemOf({ name: 'NotReadableError' }), 'busy');
  assert.equal(problemOf(new TypeError('x')), 'failed');
  assert.equal(problemOf(null), 'failed');
});
