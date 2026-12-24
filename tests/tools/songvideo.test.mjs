import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  QUALITIES, SHAPES, contain, cover, dragged, fpsOf, frameCount, inkOn, layout, namesFrom, settled, sizeOf, turnAt, videoBps, videoBytes, waveOf, zoomAt,
} from '../../src/tools/songvideo/songvideo.ts';

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a}, expected ${b}`);

test('every size is even, as H.264 needs', () => {
  for (const s of SHAPES) for (const q of QUALITIES) {
    const { width, height } = sizeOf(s, q);
    assert.ok(width % 2 === 0 && height % 2 === 0);
    assert.equal(Math.min(width, height), q);
  }
  assert.deepEqual(sizeOf('story', 720), { width: 720, height: 1280 });
});

test('nothing in the picture overlaps or leaves the frame, in any shape', () => {
  for (const s of SHAPES) for (const fit of ['fill', 'whole', 'record']) for (const moves of ['none', 'zoom', 'bars', 'wave']) for (const has of [{ title: true, artist: true }, { title: true, artist: false }, { title: false, artist: true }, { title: false, artist: false }]) {
    const { width, height } = sizeOf(s, 1080);
    const l = layout(width, height, fit, moves, has);
    const what = `${s} ${fit} ${moves} ${JSON.stringify(has)}`;
    assert.ok(l.picture.y >= 0 && l.picture.h > height * 0.35, `${what}: the picture has room`);
    let floor = l.picture.y + l.picture.h;
    if (l.text.title) {
      assert.ok(l.text.title.y - l.text.title.size * 0.8 >= floor, `${what}: title`);
      floor = l.text.title.y;
    }
    if (l.text.artist) {
      assert.ok(l.text.artist.y - l.text.artist.size * 0.8 >= floor, `${what}: artist`);
      floor = l.text.artist.y;
    }
    if (l.moving) {
      assert.ok(l.moving.y >= floor, `${what}: bars`);
      assert.ok(l.moving.y + l.moving.h <= height - 60, `${what}: bottom`);
    }
  }
});

test('a picture that fills the frame covers it, however it’s dragged or enlarged', () => {
  const [pw, ph, W, H] = [800, 600, 1920, 1080];
  let p = { zoom: 1, x: 0.5, y: 0.5 };
  for (const [dx, dy] of [[500, 500], [-9000, 20], [40, -9000], [0, 0]]) {
    p = dragged(pw, ph, W, H, p, dx, dy);
    const b = cover(pw, ph, W, H, p);
    assert.ok(b.x <= 1e-6 && b.y <= 1e-6 && b.x + b.w >= W - 1e-6 && b.y + b.h >= H - 1e-6);
  }
  const q = settled(pw, ph, W, H, { zoom: 2, x: 0, y: 1 });
  const b = cover(pw, ph, W, H, q);
  near(b.x, 0);
  near(b.y + b.h, H);
  // A drag that finds its limit doesn't have to be dragged back out of it.
  const far = dragged(pw, ph, W, H, q, 9999, 0);
  near(cover(pw, ph, W, H, dragged(pw, ph, W, H, far, -100, 0)).x, -100);
});

test('a whole picture keeps its shape and isn’t blown up without end', () => {
  const box = { x: 0, y: 0, w: 1000, h: 800 };
  const b = contain(2000, 1000, box, 1);
  near(b.w / b.h, 2);
  near(b.w, 1000);
  near(contain(100, 100, box, 1).w, 300);
});

test('the ways it moves: closer by an eighth at most, the record 33⅓ turns a minute', () => {
  near(zoomAt(0, 20), 1);
  near(zoomAt(20, 20), 1.12);
  near(turnAt(60) / (Math.PI * 2), 100 / 3);
});

test('the frames last as long as the sound; a still picture needs few, and few bits', () => {
  assert.equal(frameCount(2, 30), 60);
  assert.equal(frameCount(2.01, 30), 61);
  assert.equal(frameCount(0.001, 10), 1);
  assert.ok(fpsOf(false) < fpsOf(true));
  assert.ok(videoBps(1920, 1080, false) < videoBps(1920, 1080, true) / 2);
  assert.ok(videoBytes(210, videoBps(1920, 1080, true)) < 150e6);
});

test('words stand out from the colour behind them', () => {
  assert.equal(inkOn('#1f2a44'), '#ffffff');
  assert.equal(inkOn('#ffe14a'), '#111111');
});

test('the title and the artist from a file’s name', () => {
  assert.deepEqual(namesFrom('Avicii - Levels.mp3'), { artist: 'Avicii', title: 'Levels' });
  assert.deepEqual(namesFrom('03. Some One – A-Side (Remix).flac'), { artist: 'Some One', title: 'A-Side (Remix)' });
  assert.deepEqual(namesFrom('my_song.wav'), { artist: '', title: 'my song' });
});

test('the waveform: the part kept, its loudest at 1', () => {
  const peaks = new Float32Array(1000).map((_, i) => (i < 500 ? 0.2 : 0.8));
  const w = waveOf(peaks, 10, { start: 0, end: 10 }, 20);
  near(w[0], 0.25, 1e-5);
  near(w[19], 1, 1e-5);
  assert.ok(waveOf(peaks, 10, { start: 6, end: 9 }, 20).every((v) => v > 0.99));
});
