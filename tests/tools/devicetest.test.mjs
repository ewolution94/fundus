import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHECKS, nextOpen, FIELDS, stepField, gridFor, cellAt, cellsAlong, coverage, rmsDb, meterOf, summary, ratioText } from '../../src/tools/devicetest/devicetest.ts';
import { ROWS, DRAWN, rowUnits, isWritingKey, keyName } from '../../src/tools/devicetest/keys.ts';

const all = (s) => Object.fromEntries(CHECKS.map((id) => [id, s]));

test('eight checks, the next open one after a mark, round the list', () => {
  assert.deepEqual(CHECKS, ['screen', 'touch', 'keys', 'speakers', 'mic', 'cameras', 'vibration', 'motion']);
  const s = all('todo');
  assert.equal(nextOpen(s, null), 'screen');
  s.screen = 'ok';
  assert.equal(nextOpen(s, 'screen'), 'touch');
  s.touch = 'skip';
  s.keys = 'problem';
  assert.equal(nextOpen(s, 'touch'), 'speakers');
  // From the last, back round to the first still open.
  for (const id of CHECKS.slice(3)) s[id] = 'ok';
  s.touch = 'todo';
  assert.equal(nextOpen(s, 'motion'), 'touch');
  s.touch = 'ok';
  assert.equal(nextOpen(s, 'touch'), null);
});

test('the screen’s fields, in order, the last step closing', () => {
  assert.deepEqual(FIELDS.map((f) => f.id), ['white', 'black', 'red', 'green', 'blue', 'grey', 'gradient']);
  assert.equal(FIELDS.find((f) => f.id === 'red').paint, '#ff0000');
  assert.equal(FIELDS.find((f) => f.id === 'grey').paint, '#808080');
  assert.equal(stepField(0, 1), 1);
  assert.equal(stepField(0, -1), 0);
  assert.equal(stepField(5, 1), 6);
  assert.equal(stepField(6, 1), null);
});

test('the touch grid: cells of about 44 px, a point’s cell, a quick stroke leaves no gaps', () => {
  const g = gridFor(390, 844);
  assert.deepEqual([g.cols, g.rows], [9, 19]);
  assert.ok(Math.abs(g.cw * g.cols - 390) < 1e-9 && Math.abs(g.ch * g.rows - 844) < 1e-9);
  assert.equal(cellAt(g, 0, 0), 0);
  assert.equal(cellAt(g, 389.9, 843.9), 9 * 19 - 1);
  assert.equal(cellAt(g, 390, 10), -1);
  assert.equal(cellAt(g, -1, 10), -1);
  // One straight swipe across the top row touches every one of its cells.
  assert.deepEqual(cellsAlong(g, 2, 2, 388, 2), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
  // A diagonal from corner to corner passes through at least a cell per row and column.
  const diag = cellsAlong(g, 1, 1, 389, 843);
  assert.ok(diag.length >= 19);
  assert.ok(diag.includes(0) && diag.includes(9 * 19 - 1));
});

test('coverage is whole percent, and 100 only when every cell is in', () => {
  assert.equal(coverage(0, 171), 0);
  assert.equal(coverage(85, 171), 49);
  assert.equal(coverage(170, 171), 99);
  assert.equal(coverage(171, 171), 100);
  assert.equal(coverage(3, 0), 0);
});

test('the meter: dBFS from samples, and its fill', () => {
  assert.equal(rmsDb(new Float32Array(128)), -Infinity);
  assert.ok(Math.abs(rmsDb(new Float32Array(128).fill(1))) < 1e-9);
  assert.ok(Math.abs(rmsDb(new Float32Array(128).fill(0.1)) + 20) < 1e-6);
  // A full-scale sine is −3 dB.
  const sine = Float32Array.from({ length: 4800 }, (_, i) => Math.sin((2 * Math.PI * 440 * i) / 48000));
  assert.ok(Math.abs(rmsDb(sine) + 3.0103) < 0.01);
  assert.equal(meterOf(-60), 0);
  assert.equal(meterOf(-30), 0.5);
  assert.equal(meterOf(0), 1);
  assert.equal(meterOf(-Infinity), 0);
});

test('the summary: the facts on top, a line per check, details and notes', () => {
  const text = summary(
    'Used device test, 26 November 2026',
    [
      ['Screen', '390 × 844 px, 1170 × 2532 device pixels'],
      ['Touch points', '5'],
    ],
    [
      { name: 'Screen', status: 'OK' },
      { name: 'Touch', status: 'OK', detail: '100 % of the grid, up to 5 at once' },
      { name: 'Keys', status: 'Problem', detail: '41 keys pressed', note: '  the  F5 key\nsticks ' },
      { name: 'Speakers', status: 'Skipped', note: '' },
    ],
  );
  assert.equal(
    text,
    [
      'Used device test, 26 November 2026',
      '',
      'Screen: 390 × 844 px, 1170 × 2532 device pixels',
      'Touch points: 5',
      '',
      'Screen: OK',
      'Touch: OK (100 % of the grid, up to 5 at once)',
      'Keys: Problem (41 keys pressed) – the F5 key sticks',
      'Speakers: Skipped',
    ].join('\n'),
  );
  assert.equal(ratioText(3), '3');
  assert.equal(ratioText(2.625), '2.63');
});

test('the keyboard: rows about 15 units, every key once, labels for the writing keys', () => {
  for (const row of ROWS.slice(1, 6)) assert.equal(rowUnits(row), 15);
  const codes = ROWS.flat().map((k) => k.code);
  assert.equal(new Set(codes).size, codes.length);
  assert.equal(DRAWN.size, codes.length);
  for (const c of ['KeyA', 'Digit0', 'Space', 'Enter', 'IntlBackslash', 'ArrowUp', 'F12', 'Escape']) assert.ok(DRAWN.has(c), c);
  assert.ok(isWritingKey('KeyZ') && isWritingKey('Semicolon') && !isWritingKey('ShiftLeft') && !isWritingKey('F1'));
  assert.equal(keyName('a', 'KeyA'), 'A · KeyA');
  assert.equal(keyName(' ', 'Space'), 'Space');
  assert.equal(keyName('Shift', 'ShiftLeft'), 'Shift · ShiftLeft');
  assert.equal(keyName('Enter', 'NumpadEnter'), 'Enter · NumpadEnter');
});
