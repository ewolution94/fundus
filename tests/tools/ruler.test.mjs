import { test } from 'node:test';
import assert from 'node:assert/strict';
import { screenKey, fromCard, clampPpm, ticks, sixteenths, stepMm, snapMm, GUESS_PX_PER_MM, CARD_W_MM, MM_PER_IN } from '../../src/tools/ruler/ruler.ts';

test('the guess is CSS’s own inch, 96 px', () => {
  assert.equal(Math.round(GUESS_PX_PER_MM * 25.4 * 1e9) / 1e9, 96);
});

test('a screen is the same screen in portrait and landscape', () => {
  assert.equal(screenKey(390, 844, 3), '844x390@3');
  assert.equal(screenKey(844, 390, 3), '844x390@3');
  assert.equal(screenKey(1440, 900, 2), '1440x900@2');
  // Browser zoom changes the ratio, and so the key.
  assert.equal(screenKey(1440, 900, 2.2000000001), '1440x900@2.2');
});

test('the card sets pixels per millimetre from its long side', () => {
  assert.ok(Math.abs(fromCard(85.6 * 6) - 6) < 1e-12);
  assert.equal(CARD_W_MM, 85.6);
  // A slip beyond any real screen is held back.
  assert.equal(fromCard(10), 1.5);
  assert.equal(fromCard(5000), 16);
  assert.equal(clampPpm(NaN), GUESS_PX_PER_MM);
});

test('metric ticks: every millimetre, longer every 5, numbered every centimetre', () => {
  const t = ticks(100, 4, 'metric');
  assert.equal(t.length, 26); // 0 … 25 mm in 100 px
  assert.deepEqual(t[0], { at: 0, size: 4, label: '0' });
  assert.deepEqual(t[5], { at: 20, size: 3 });
  assert.deepEqual(t[10], { at: 40, size: 4, label: '1' });
  assert.deepEqual(t[1], { at: 4, size: 1 });
  // Too dense to draw every millimetre: only the fifths and the tens.
  const coarse = ticks(100, 2, 'metric');
  assert.ok(coarse.every((k) => k.size >= 3));
  assert.equal(coarse.length, 11);
});

test('imperial ticks: sixteenths, then eighths, quarters and halves each longer, numbered every inch', () => {
  const ppm = 96 / 25.4; // 6 px a sixteenth
  const t = ticks(96 * 2, ppm, 'imperial');
  assert.equal(t.length, 33);
  assert.deepEqual(t.map((k) => k.size).slice(0, 17), [4, 0, 1, 0, 2, 0, 1, 0, 3, 0, 1, 0, 2, 0, 1, 0, 4]);
  assert.equal(t[16].label, '1');
  assert.ok(Math.abs(t[16].at - 96) < 1e-9);
  // At 1.5 px a mm a sixteenth is under 3 px: every other one.
  assert.ok(ticks(200, 1.5, 'imperial').every((k, i, all) => i === 0 || k.at - all[i - 1].at >= 3));
});

test('inches as a tape measure says them', () => {
  assert.equal(sixteenths(1 + 11 / 16), '1 11/16');
  assert.equal(sixteenths(0.375), '3/8');
  assert.equal(sixteenths(2), '2');
  assert.equal(sixteenths(2.499), '2 1/2');
  assert.equal(sixteenths(0.01), '0');
});

test('keyboard steps: a millimetre or a sixteenth, bigger with Shift, kept on the ruler', () => {
  assert.equal(stepMm('metric', false), 1);
  assert.equal(stepMm('metric', true), 10);
  assert.equal(stepMm('imperial', false), MM_PER_IN / 16);
  assert.equal(stepMm('imperial', true), MM_PER_IN / 4);
  assert.equal(snapMm(12.4, 'metric', 100), 12);
  assert.equal(snapMm(-3, 'metric', 100), 0);
  assert.equal(snapMm(140, 'metric', 100), 100);
  assert.equal(snapMm(MM_PER_IN * 0.52, 'imperial', 100), MM_PER_IN / 2);
});
