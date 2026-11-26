// The numbers of Reaction time. Plain TypeScript with erasable types, tested as it is.
//
// The wait before the field turns is drawn fairly from crypto words (learnings/randomness.md): a
// whole number of milliseconds from 1,500 to 5,000, by rejection, never by scaling a float. A time
// runs from the frame the change was shown (its requestAnimationFrame timestamp) to the input
// event's timeStamp; both count from the page's time origin.

import { fairInt, cryptoWords, type WordSource } from '../../lib/random.ts';

export const ROUNDS = 5;
export const MIN_DELAY_MS = 1500;
export const MAX_DELAY_MS = 5000;

/** How long the field waits before it turns, in whole ms, MIN_DELAY_MS to MAX_DELAY_MS inclusive. */
export function delayMs(words: WordSource = cryptoWords): number {
  return MIN_DELAY_MS + fairInt(MAX_DELAY_MS - MIN_DELAY_MS + 1, words);
}

/** A reaction in whole ms, or null when the input came before the change was shown (too early). */
export function reactionMs(shownAt: number | null, inputAt: number): number | null {
  if (shownAt === null || !Number.isFinite(shownAt) || !Number.isFinite(inputAt) || inputAt < shownAt) return null;
  return Math.round(inputAt - shownAt);
}

/** The middle time (the mean of the two middle ones for an even count); NaN for none. */
export function median(times: readonly number[]): number {
  if (!times.length) return NaN;
  const s = [...times].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** The fastest time; NaN for none. */
export function best(times: readonly number[]): number {
  return times.length ? Math.min(...times) : NaN;
}
