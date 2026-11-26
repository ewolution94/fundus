// The ruler's sums. Plain TypeScript with erasable types, tested as it is.
//
// A page can't know how big its pixels are: CSS says 96 px to the inch, and screens differ widely
// from that. So the ruler is set once with a bank card (ISO/IEC 7810 ID-1, 85.60 × 53.98 mm), and
// the result, CSS pixels per millimetre, is kept for this screen: its size and pixel ratio (which
// browser zoom changes too), the same whichever way round the phone is held.

export const CARD_W_MM = 85.6;
export const CARD_H_MM = 53.98;
export const CARD_R_MM = 3.18;
export const MM_PER_IN = 25.4;
/** CSS's own inch: 96 px. What the ruler uses until it's set. */
export const GUESS_PX_PER_MM = 96 / MM_PER_IN;
/** What a real screen can be (a 4K TV at 1× to a phone at 1×), to catch a slip. */
export const MIN_PX_PER_MM = 1.5;
export const MAX_PX_PER_MM = 16;

export type Unit = 'metric' | 'imperial';

/** This screen, the same in portrait and landscape: "1440x900@2". */
export function screenKey(width: number, height: number, ratio: number): string {
  const r = Math.round(ratio * 100) / 100;
  return `${Math.max(width, height)}x${Math.min(width, height)}@${r}`;
}

/** Pixels per millimetre from the outline's long side when it matches the card. */
export function fromCard(longSidePx: number): number {
  return clampPpm(longSidePx / CARD_W_MM);
}

export function clampPpm(ppm: number): number {
  if (!Number.isFinite(ppm)) return GUESS_PX_PER_MM;
  return Math.min(MAX_PX_PER_MM, Math.max(MIN_PX_PER_MM, ppm));
}

export interface Tick {
  /** Along the ruler, in CSS px from its zero. */
  at: number;
  /** 4 the longest (a centimetre, an inch), then a half (5 mm, half an inch), a quarter inch, an
   *  eighth or a millimetre, and 0 a sixteenth. */
  size: 0 | 1 | 2 | 3 | 4;
  /** The number written under it, if any. */
  label?: string;
}

/** The ticks along `lengthPx`: millimetres (every 5th longer, every 10th numbered in cm) or sixteenths
 *  of an inch (eighths, quarters, halves longer, every inch numbered). Fine ticks that would sit
 *  closer than 3 px are left out. */
export function ticks(lengthPx: number, ppm: number, unit: Unit): Tick[] {
  const out: Tick[] = [];
  if (!(lengthPx > 0) || !(ppm > 0)) return out;
  if (unit === 'metric') {
    const fine = ppm >= 3;
    for (let mm = 0; mm * ppm <= lengthPx + 0.01; mm++) {
      const at = mm * ppm;
      if (mm % 10 === 0) out.push({ at, size: 4, label: String(mm / 10) });
      else if (mm % 5 === 0) out.push({ at, size: 3 });
      else if (fine) out.push({ at, size: 1 });
    }
    return out;
  }
  const perSixteenth = (ppm * MM_PER_IN) / 16;
  const step = perSixteenth >= 3 ? 1 : perSixteenth * 2 >= 3 ? 2 : 4;
  for (let s = 0; s * perSixteenth <= lengthPx + 0.01; s += step) {
    const at = s * perSixteenth;
    if (s % 16 === 0) out.push({ at, size: 4, label: String(s / 16) });
    else if (s % 8 === 0) out.push({ at, size: 3 });
    else if (s % 4 === 0) out.push({ at, size: 2 });
    else if (s % 2 === 0) out.push({ at, size: 1 });
    else out.push({ at, size: 0 });
  }
  return out;
}

/** Inches to the nearest sixteenth, as a tape measure says it: "1 11/16", "3/8", "2". */
export function sixteenths(inches: number): string {
  const n = Math.round(Math.abs(inches) * 16);
  const whole = Math.floor(n / 16);
  let num = n % 16;
  let den = 16;
  while (num && num % 2 === 0) {
    num /= 2;
    den /= 2;
  }
  if (!num) return String(whole);
  return whole ? `${whole} ${num}/${den}` : `${num}/${den}`;
}

/** One step of a marker by the keyboard: a millimetre or a sixteenth of an inch (big: a centimetre or
 *  a quarter inch), in mm. */
export function stepMm(unit: Unit, big: boolean): number {
  if (unit === 'metric') return big ? 10 : 1;
  return big ? MM_PER_IN / 4 : MM_PER_IN / 16;
}

/** A marker placed on the nearest step of the unit (for the keyboard), kept on the ruler. */
export function snapMm(mm: number, unit: Unit, lengthMm: number): number {
  const s = stepMm(unit, false);
  return Math.min(lengthMm, Math.max(0, Math.round(mm / s) * s));
}
