import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planckXy, daylightXy, lightXy, kelvinLinear, lightRgb, encode, css, clampTo, feel, MIN_K, MAX_K } from '../../src/tools/ringlight/ringlight.ts';

const near = (a, b, eps, msg = '') => assert.ok(Math.abs(a - b) <= eps, `${msg} ${a} ≠ ${b}`);

test('the Planckian locus at known points (CIE 1931 xy)', () => {
  // Illuminant A, a tungsten bulb: 2856 K at (0.4476, 0.4074).
  const [ax, ay] = planckXy(2856);
  near(ax, 0.4476, 0.001, 'A x');
  near(ay, 0.4074, 0.001, 'A y');
  const [x3, y3] = planckXy(3000);
  near(x3, 0.4369, 0.0005, '3000 K x');
  near(y3, 0.4041, 0.0005, '3000 K y');
});

test('the daylight locus lands on D65 and D50', () => {
  const [x65, y65] = daylightXy(6500);
  near(x65, 0.3127, 0.0003, 'D65 x');
  near(y65, 0.329, 0.0003, 'D65 y');
  const [x50, y50] = daylightXy(5000);
  near(x50, 0.3457, 0.0003, 'D50 x');
  near(y50, 0.3585, 0.0003, 'D50 y');
});

test('bulb below 4,000 K, daylight from 5,000 K, a blend between', () => {
  assert.deepEqual(lightXy(3000), planckXy(3000));
  assert.deepEqual(lightXy(5500), daylightXy(5500));
  const mid = lightXy(4500);
  const p = planckXy(4500);
  const d = daylightXy(4500);
  near(mid[0], (p[0] + d[0]) / 2, 1e-12);
  near(mid[1], (p[1] + d[1]) / 2, 1e-12);
});

test('6,500 K at full brightness is the screen’s white', () => {
  assert.deepEqual(lightRgb(6500, 100), [255, 255, 255]);
  assert.equal(css(lightRgb(6500, 100)), 'rgb(255, 255, 255)');
});

test('warmer is redder: red near full, green and blue fall away, smoothly', () => {
  assert.deepEqual(lightRgb(2700, 100), [255, 173, 89]);
  let last = null;
  for (let k = MIN_K; k <= MAX_K; k += 100) {
    const [r, g, b] = kelvinLinear(k);
    assert.ok(r >= 0.998, `${k}: red ${r}`);
    if (last) {
      assert.ok(g >= last[1] - 1e-9 && b >= last[2] - 1e-9, `${k}: green and blue climb`);
      assert.ok(b - last[2] < 0.05, `${k}: no jump`);
    }
    last = [r, g, b];
  }
});

test('brightness scales the light, then the curve: 50 % isn’t half the bytes', () => {
  for (const c of lightRgb(6500, 50)) assert.ok(Math.abs(c - 188) <= 1, `50 %: ${c}`);
  for (const c of lightRgb(6500, 20)) assert.ok(Math.abs(c - 124) <= 1, `20 %: ${c}`);
  near(encode(0.5), 0.7354, 1e-4);
  near(encode(0.002), 0.02584, 1e-5);
  assert.deepEqual(lightRgb(6500, 0), [0, 0, 0]);
});

test('kept values come back on the slider’s steps and range', () => {
  assert.equal(clampTo(4530, 2700, 6500, 100), 4500);
  assert.equal(clampTo(9000, 2700, 6500, 100), 6500);
  assert.equal(clampTo(1000, 2700, 6500, 100), 2700);
  assert.equal(clampTo(NaN, 20, 100, 5), 100);
  assert.equal(clampTo(33, 20, 100, 5), 35);
  assert.deepEqual([feel(2700), feel(4000), feel(5600)], ['warm', 'neutral', 'cool']);
});
