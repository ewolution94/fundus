import { test } from 'node:test';
import assert from 'node:assert/strict';
import { delayMs, reactionMs, median, best, MIN_DELAY_MS, MAX_DELAY_MS, ROUNDS } from '../../src/tools/reaction/reaction.ts';
import { seededWords } from '../../src/lib/random.ts';

/** A source that hands out the given words in turn. */
const words = (...list) => {
  let i = 0;
  return () => list[i++ % list.length];
};

test('the wait is a whole number of ms from 1,500 to 5,000, both ends included', () => {
  assert.equal(MIN_DELAY_MS, 1500);
  assert.equal(MAX_DELAY_MS, 5000);
  // 3,501 possible waits: word % 3501 on a word under the limit.
  assert.equal(delayMs(words(0)), 1500);
  assert.equal(delayMs(words(3500)), 5000);
  assert.equal(delayMs(words(3501)), 1500);
  assert.equal(delayMs(words(1234)), 2734);
});

test('the wait rejects the words above the largest multiple, never scales a float', () => {
  const limit = Math.floor(2 ** 32 / 3501) * 3501;
  // The last word below the limit is used; the one at it is drawn again.
  assert.equal(delayMs(words(limit - 1)), 1500 + ((limit - 1) % 3501));
  assert.equal(delayMs(words(limit, 7)), 1507);
  assert.equal(delayMs(words(2 ** 32 - 1, 2 ** 32 - 2, 10)), 1510);
});

test('a seeded source keeps every wait in range and reaches both ends of it', () => {
  const src = seededWords(42);
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < 200_000; i++) {
    const d = delayMs(src);
    assert.ok(Number.isInteger(d) && d >= 1500 && d <= 5000, String(d));
    lo = Math.min(lo, d);
    hi = Math.max(hi, d);
  }
  assert.equal(lo, 1500);
  assert.equal(hi, 5000);
});

test('the default source is crypto, never Math.random', () => {
  const real = Math.random;
  Math.random = () => {
    throw new Error('Math.random used');
  };
  try {
    for (let i = 0; i < 100; i++) {
      const d = delayMs();
      assert.ok(d >= 1500 && d <= 5000);
    }
  } finally {
    Math.random = real;
  }
});

test('a time runs from the frame that showed the change to the input', () => {
  assert.equal(reactionMs(1000, 1212.4), 212);
  assert.equal(reactionMs(1000, 1212.6), 213);
  assert.equal(reactionMs(1000, 1000), 0);
  // Before the frame, or before the change was drawn at all: too early.
  assert.equal(reactionMs(1000, 999.9), null);
  assert.equal(reactionMs(null, 1200), null);
  assert.equal(reactionMs(NaN, 1200), null);
});

test('the median and the best of five rounds', () => {
  assert.equal(ROUNDS, 5);
  assert.equal(median([250, 212, 301, 199, 240]), 240);
  assert.equal(best([250, 212, 301, 199, 240]), 199);
  assert.equal(median([300, 200]), 250);
  assert.equal(median([212]), 212);
  assert.ok(Number.isNaN(median([])));
  assert.ok(Number.isNaN(best([])));
  // The list given isn't sorted in place.
  const list = [3, 1, 2];
  median(list);
  assert.deepEqual(list, [3, 1, 2]);
});
