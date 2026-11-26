import { test } from 'node:test';
import assert from 'node:assert/strict';
import { positions, tileCount, weights, tileInput, upscale, half, hasAlpha, bleed, fitCap, suffix, Stopped, TILE, SCALE } from '../../src/tools/upscale/upscale.ts';

/** A stand-in for the model: each input pixel becomes a 4 × 4 block of itself. */
const nearest = async (input) => {
  const n = TILE * TILE;
  const O = TILE * SCALE;
  const out = new Float32Array(3 * O * O);
  for (let c = 0; c < 3; c++)
    for (let y = 0; y < O; y++)
      for (let x = 0; x < O; x++) out[c * O * O + y * O + x] = input[c * n + Math.floor(y / SCALE) * TILE + Math.floor(x / SCALE)];
  return out;
};

/** A picture with something different in every pixel. */
function picture(w, h) {
  const p = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      p[i] = (x * 7 + y * 3) % 256;
      p[i + 1] = (x * 13) % 256;
      p[i + 2] = (y * 11) % 256;
      p[i + 3] = 255;
    }
  return p;
}

test('tiles start at 0, end at the edge and overlap by at least 16 px', () => {
  assert.deepEqual(positions(100), [0]);
  assert.deepEqual(positions(128), [0]);
  assert.deepEqual(positions(240), [0, 112]);
  const p = positions(1024);
  assert.equal(p[0], 0);
  assert.equal(p.at(-1), 1024 - 128);
  for (let i = 1; i < p.length; i++) assert.ok(p[i - 1] + 128 - p[i] >= 16, `overlap at ${i}`);
  assert.equal(tileCount(1024, 1024), 81);
  assert.equal(tileCount(240, 135), 4);
});

test("a tile's weights fall off only towards a neighbour", () => {
  const alone = weights(0, 1, 512);
  assert.ok(alone.every((v) => v === 1));
  const first = weights(0, 3, 512);
  assert.equal(first[0], 1);
  assert.ok(first[511] < 0.01 && first[511] > 0);
  const middle = weights(1, 3, 512);
  assert.ok(middle[0] < 0.01 && middle[511] < 0.01);
  assert.equal(middle[256], 1);
});

test('a tile past the edge repeats the last row and column', () => {
  const p = picture(3, 2);
  const t = tileInput(p, 3, 2, 0, 0);
  const n = TILE * TILE;
  assert.equal(t.length, 3 * n);
  const f = (v) => Math.fround(v / 255);
  assert.equal(t[0], f(p[0]));
  assert.equal(t[5], f(p[(0 * 3 + 2) * 4]), 'x 5 is the last column');
  assert.equal(t[TILE * 9 + 1], f(p[(1 * 3 + 1) * 4]), 'y 9 is the last row');
  assert.equal(t[n + 1], f(p[5]), 'green in the second plane');
});

test('tiled, the picture comes out exactly as if the model had seen it whole: no seams', async () => {
  for (const [w, h] of [[300, 200], [97, 61], [128, 129], [260, 140]]) {
    const p = picture(w, h);
    let calls = 0;
    const out = await upscale(p, w, h, (input) => {
      calls++;
      return nearest(input);
    });
    assert.equal(out.length, w * SCALE * h * SCALE * 4);
    assert.equal(calls, tileCount(w, h));
    let worst = 0;
    for (let y = 0; y < h * SCALE; y++)
      for (let x = 0; x < w * SCALE; x++) {
        const o = (y * w * SCALE + x) * 4;
        const s = (Math.floor(y / SCALE) * w + Math.floor(x / SCALE)) * 4;
        for (let c = 0; c < 3; c++) worst = Math.max(worst, Math.abs(out[o + c] - p[s + c]));
        assert.equal(out[o + 3], 255);
      }
    assert.ok(worst <= 1, `${w} × ${h}: off by ${worst}`);
  }
});

test('progress comes per tile, and a stop ends the work between tiles', async () => {
  const seen = [];
  await upscale(picture(240, 135), 240, 135, nearest, { onTile: (d, t) => seen.push(`${d}/${t}`) });
  assert.deepEqual(seen, ['1/4', '2/4', '3/4', '4/4']);
  let n = 0;
  await assert.rejects(
    upscale(picture(240, 135), 240, 135, nearest, { onTile: () => n++, stopped: () => n >= 2 }),
    (e) => e instanceof Stopped,
  );
  assert.equal(n, 2);
});

test('halved: each 2 × 2 block averaged, colour weighted by alpha', () => {
  const p = new Uint8ClampedArray([
    10, 20, 30, 255, 30, 40, 50, 255, 200, 0, 0, 0, 0, 0, 200, 255,
    50, 60, 70, 255, 70, 80, 90, 255, 0, 0, 0, 0, 0, 0, 0, 0,
  ]);
  const h = half(p, 4, 2);
  assert.deepEqual([...h.slice(0, 4)], [40, 50, 60, 255]);
  assert.deepEqual([...h.slice(4, 8)], [0, 0, 200, 64], 'only the visible pixel gives the colour');
});

test('transparency is found, and its ground takes the neighbours’ colour', () => {
  const p = new Uint8ClampedArray([200, 100, 50, 255, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(hasAlpha(p), true);
  assert.equal(hasAlpha(new Uint8ClampedArray([1, 2, 3, 255])), false);
  const b = bleed(p, 3, 1);
  assert.deepEqual([...b], [200, 100, 50, 255, 200, 100, 50, 0, 200, 100, 50, 0]);
  assert.deepEqual([...bleed(new Uint8ClampedArray(8), 2, 1)], [0, 0, 0, 0, 0, 0, 0, 0], 'nothing visible: nothing to take');
});

test('over 1024 px a copy is fitted; the names say the factor', () => {
  assert.deepEqual(fitCap(800, 600), { width: 800, height: 600, over: false });
  assert.deepEqual(fitCap(1600, 900), { width: 1024, height: 576, over: true });
  assert.equal(suffix(4), '4x');
  assert.equal(suffix(2), '2x');
});
