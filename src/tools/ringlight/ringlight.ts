// The colour of the ring light. Plain TypeScript with erasable types, tested as it is.
//
// A colour temperature is a point on a curve of chromaticities: below 4,000 K a bulb's, the
// Planckian locus (Kim et al.'s cubic fit), from 5,000 K daylight's, the CIE daylight locus, and in
// between a blend of the two, so 6,500 K is the screen's own white (sRGB's white is D65). The point
// becomes XYZ at full luminance, then linear sRGB, scaled so its brightest channel is 1 (the most a
// screen gives of that colour). Brightness scales the light itself (linear), then sRGB's curve makes
// the bytes.

export const MIN_K = 2700;
export const MAX_K = 6500;
export const STEP_K = 100;
export const MIN_LEVEL = 20;
export const MAX_LEVEL = 100;
export const STEP_LEVEL = 5;

/** The Planckian locus (Kim et al. 2002), 1,667 to 25,000 K. */
export function planckXy(k: number): [number, number] {
  const t = k;
  const x = t <= 4000 ? -0.2661239e9 / t ** 3 - 0.2343589e6 / t ** 2 + 0.8776956e3 / t + 0.17991 : -3.0258469e9 / t ** 3 + 2.1070379e6 / t ** 2 + 0.2226347e3 / t + 0.24039;
  const y =
    t <= 2222
      ? -1.1063814 * x ** 3 - 1.3481102 * x ** 2 + 2.18555832 * x - 0.20219683
      : t <= 4000
        ? -0.9549476 * x ** 3 - 1.37418593 * x ** 2 + 2.09137015 * x - 0.16748867
        : 3.081758 * x ** 3 - 5.8733867 * x ** 2 + 3.75112997 * x - 0.37001483;
  return [x, y];
}

/** The CIE daylight locus, 4,000 to 25,000 K. The temperature is read on today's scale (c2 =
 *  1.4388 × 10⁻² m·K), so 6,500 K is D65 (6,504 K on the old one). */
export function daylightXy(k: number): [number, number] {
  const t = (k * 1.4388) / 1.438;
  const x = t <= 7000 ? -4.607e9 / t ** 3 + 2.9678e6 / t ** 2 + 0.09911e3 / t + 0.244063 : -2.0064e9 / t ** 3 + 1.9018e6 / t ** 2 + 0.24748e3 / t + 0.23704;
  return [x, -3 * x * x + 2.87 * x - 0.275];
}

/** The light's chromaticity at a temperature (clamped to 1,667 … 25,000 K). */
export function lightXy(k: number): [number, number] {
  const t = Math.min(25000, Math.max(1667, k));
  if (t <= 4000) return planckXy(t);
  if (t >= 5000) return daylightXy(t);
  const f = (t - 4000) / 1000;
  const p = planckXy(t);
  const d = daylightXy(t);
  return [p[0] + (d[0] - p[0]) * f, p[1] + (d[1] - p[1]) * f];
}

/** Linear sRGB (0 … 1 each), the brightest channel at 1. */
export function kelvinLinear(k: number): [number, number, number] {
  const [x, y] = lightXy(k);
  const X = x / y;
  const Z = (1 - x - y) / y;
  const rgb: [number, number, number] = [3.2406 * X - 1.5372 - 0.4986 * Z, -0.9689 * X + 1.8758 + 0.0415 * Z, 0.0557 * X - 0.204 + 1.057 * Z];
  const top = Math.max(...rgb);
  return rgb.map((v) => Math.min(1, Math.max(0, v / top))) as [number, number, number];
}

/** sRGB's transfer curve, linear light to the encoded value. */
export const encode = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

/** The colour as sRGB bytes, at a brightness in percent (20 … 100) of the light. */
export function lightRgb(k: number, level: number): [number, number, number] {
  const l = Math.min(MAX_LEVEL, Math.max(0, level)) / 100;
  return kelvinLinear(k).map((v) => Math.round(encode(v * l) * 255)) as [number, number, number];
}

export const css = ([r, g, b]: [number, number, number]) => `rgb(${r}, ${g}, ${b})`;

/** Keeps a remembered value on the slider's steps and inside its range. */
export function clampTo(v: number, min: number, max: number, step: number): number {
  if (!Number.isFinite(v)) return max;
  return Math.min(max, Math.max(min, Math.round((v - min) / step) * step + min));
}

/** Words for a temperature, as the bulbs on a shelf say it. */
export function feel(k: number): 'warm' | 'neutral' | 'cool' {
  return k < 3500 ? 'warm' : k < 5000 ? 'neutral' : 'cool';
}
