// The geometry of the spirit level. Plain TypeScript with erasable types, tested as it is.
//
// DeviceOrientationEvent gives beta (front to back) and gamma (left to right) in degrees; the
// rotation they describe is R = Rz(alpha) · Rx(beta) · Ry(gamma) (the W3C spec), so the direction
// "up" in the device's own frame (x to the right of the screen, y to its top, z out of it) is the
// third row of R: (−cos β · sin γ, sin β, cos β · cos γ). Alpha (the compass) doesn't change it. The
// page may be turned with the phone, so that vector is turned into the screen's frame by the screen's
// orientation angle before anything is read from it.
//
// Lying flat, the bubble goes to the higher side: its place is the up vector's part along the screen,
// and the two angles are those of the screen's x and y axes against the horizon. On its edge, the
// reading is how far the screen's nearest axis is turned from the vertical.

export type Vec = [number, number, number];
export type Surface = 'flat' | 'edge';

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;

/** "Up" in the device's frame, from the event's beta and gamma (degrees). */
export function upVector(beta: number, gamma: number): Vec {
  const b = beta * RAD;
  const g = gamma * RAD;
  return [-Math.cos(b) * Math.sin(g), Math.sin(b), Math.cos(b) * Math.cos(g)];
}

/** A device-frame vector in the screen's frame, the screen turned by `angle` (screen.orientation.angle:
 *  90 when the phone is turned a quarter anticlockwise and the page turned with it). */
export function toScreen(u: Vec, angle: number): Vec {
  const a = angle * RAD;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [u[0] * c - u[1] * s, u[0] * s + u[1] * c, u[2]];
}

/** Lying flat: the tilt along the screen's width (x, positive when the right side is higher) and its
 *  height (y, positive when the top is higher), and the surface's whole tilt, in degrees. */
export function flatAngles(u: Vec): { x: number; y: number; tilt: number } {
  const z = Math.max(1e-9, Math.abs(u[2]));
  return {
    x: Math.atan2(u[0], z) * DEG,
    y: Math.atan2(u[1], z) * DEG,
    tilt: Math.atan2(Math.hypot(u[0], u[1]), z) * DEG,
  };
}

/** The whole tilt from the two axis angles (after a calibration took something off each). */
export function tiltOf(x: number, y: number): number {
  return Math.atan(Math.hypot(Math.tan(x * RAD), Math.tan(y * RAD))) * DEG;
}

export type Down = 0 | 90 | 180 | 270;

/** On its edge: which edge is down (0 the bottom, 90 the left, 180 the top, 270 the right) and how far
 *  the screen is turned from level on it, in degrees (positive anticlockwise: the right side higher). */
export function edgeAngle(u: Vec): { down: Down; angle: number } {
  const theta = Math.atan2(u[0], u[1]) * DEG;
  const snap = Math.round(theta / 90) * 90;
  const down = (((snap % 360) + 360) % 360) as Down;
  return { down, angle: theta - snap };
}

/** Which way it lies, with some give between the two so it doesn't flicker at 55°. */
export function surfaceOf(u: Vec, before: Surface): Surface {
  const tilt = Math.acos(Math.min(1, Math.abs(u[2]) / Math.max(1e-9, Math.hypot(u[0], u[1], u[2])))) * DEG;
  if (tilt < 50) return 'flat';
  if (tilt > 60) return 'edge';
  return before;
}

/** A steadier vector: each reading moves it part of the way (k of 1). */
export function smooth(before: Vec | null, next: Vec, k = 0.3): Vec {
  if (!before) return next;
  return [before[0] + (next[0] - before[0]) * k, before[1] + (next[1] - before[1]) * k, before[2] + (next[2] - before[2]) * k];
}

/** A slope in percent (rise over run) for an angle in degrees. */
export function slopePercent(deg: number): number {
  return Math.tan(Math.abs(deg) * RAD) * 100;
}

/** Where the bubble sits, as a part of the vial's reach (−1 … 1 on each axis, kept inside the circle):
 *  `full` degrees take it to the rim. */
export function bubbleAt(x: number, y: number, full: number): { x: number; y: number } {
  let bx = x / full;
  let by = y / full;
  const r = Math.hypot(bx, by);
  if (r > 1) {
    bx /= r;
    by /= r;
  }
  return { x: bx, y: by };
}

/** One decimal, and never "−0.0". */
export function tenth(deg: number): number {
  const v = Math.round(deg * 10) / 10;
  return Object.is(v, -0) ? 0 : v;
}
