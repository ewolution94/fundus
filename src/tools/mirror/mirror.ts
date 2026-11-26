// The sums of Mirror. Plain TypeScript with erasable types, tested as it is.

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 3;
export const STEP_ZOOM = 0.1;

/** A camera's own zoom, as getCapabilities() gives it. */
export interface ZoomRange {
  min: number;
  max: number;
  step?: number;
}

/**
 * How a zoom factor (1 … 3) is made: the camera's own zoom as far as it goes (sharper, where the
 * browser lets a page set it), and a CSS scale for the rest. `track` is null when the camera can't
 * zoom; `css` is what's left over, 1 when the camera did it all.
 */
export function zoomPlan(range: ZoomRange | null | undefined, want: number): { track: number | null; css: number } {
  const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number.isFinite(want) ? want : 1));
  if (!range || !(range.max > range.min) || !(range.min > 0)) return { track: null, css: round(z) };
  // The camera's zoom counts from its own minimum (usually 1).
  const target = range.min * z;
  let track = Math.min(range.max, Math.max(range.min, target));
  if (range.step && range.step > 0) track = Math.min(range.max, range.min + Math.round((track - range.min) / range.step) * range.step);
  return { track: round(track), css: round(target / track) };
}

/** The still's size: the frame's own, at most `max` on its long side. */
export function stillSize(width: number, height: number, max = 1920): { width: number; height: number } {
  if (!(width > 0) || !(height > 0)) return { width: 0, height: 0 };
  const k = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) };
}

/** A zoom as the slider says it: "1.5×". */
export function zoomLabel(z: number, mark: 'comma' | 'point' = 'point'): string {
  const s = (Math.round(z * 10) / 10).toFixed(1);
  return `${mark === 'comma' ? s.replace('.', ',') : s}×`;
}

const round = (v: number) => Math.round(v * 1000) / 1000;
