// The astronomy of F-511 Sun & moon, all in the page. The sun by NOAA's solar calculator (Jean
// Meeus's Astronomical Algorithms, the low-precision series): its height at any instant, and the
// day's events found where the height crosses each line: sunrise and sunset at −0.833° (the
// refraction and the sun's half width), civil, nautical and astronomical twilight at −6°, −12° and
// −18°, the golden hour from −4° to +6° and the blue hour from −6° to −4°. Between the sun's low
// point and its noon the height only climbs (and after noon only falls), so each line is crossed
// at most once a side and bisection finds it; a side that never crosses is the polar day or night.
// The moon by Meeus ch. 47 (the main terms of ELP-2000/82: a few arc seconds), its phase by ch. 48,
// the phases' times as roots of the elongation, rise and set where its height crosses
// 0.7275·parallax − 0.567°. Times are milliseconds since 1970 (UTC). Plain TypeScript with
// erasable types.

const RAD = Math.PI / 180;
const DAY = 86_400_000;
const HOUR = 3_600_000;
const mod = (x: number, m: number) => ((x % m) + m) % m;
const sin = (d: number) => Math.sin(d * RAD);
const cos = (d: number) => Math.cos(d * RAD);

/** Julian date of an instant. */
export const julian = (t: number) => t / DAY + 2440587.5;
/** Julian centuries since J2000.0. */
const centuries = (t: number) => (julian(t) - 2451545) / 36525;

/** Terrestrial minus universal time, seconds: NASA's polynomial for 2005–2050, a parabola outside. */
export function deltaT(t: number): number {
  const y = new Date(t).getUTCFullYear() + new Date(t).getUTCMonth() / 12;
  if (y >= 2005 && y < 2050) {
    const u = y - 2000;
    return 62.92 + 0.32217 * u + 0.005589 * u * u;
  }
  const u = (y - 1820) / 100;
  return -20 + 32 * u * u;
}

// ── The sun ──────────────────────────────────────────────────────────────────────────────────

export interface SunPlace {
  /** Declination, degrees. */
  decl: number;
  /** Equation of time, minutes. */
  eot: number;
  /** Apparent ecliptic longitude, degrees. */
  lambda: number;
  /** Distance, astronomical units. */
  r: number;
  /** Obliquity of the ecliptic, corrected, degrees. */
  eps: number;
}

export function sunAt(t: number): SunPlace {
  const T = centuries(t);
  const L0 = mod(280.46646 + T * (36000.76983 + T * 0.0003032), 360);
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const C = sin(M) * (1.914602 - T * (0.004817 + 0.000014 * T)) + sin(2 * M) * (0.019993 - 0.000101 * T) + sin(3 * M) * 0.000289;
  const trueLong = L0 + C;
  const r = (1.000001018 * (1 - e * e)) / (1 + e * cos(M + C));
  const omega = 125.04 - 1934.136 * T;
  const lambda = trueLong - 0.00569 - 0.00478 * sin(omega);
  const eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
  const eps = eps0 + 0.00256 * cos(omega);
  const decl = Math.asin(sin(eps) * sin(lambda)) / RAD;
  const y = Math.tan((eps / 2) * RAD) ** 2;
  const eot = (4 * (y * sin(2 * L0) - 2 * e * sin(M) + 4 * e * y * sin(M) * cos(2 * L0) - 0.5 * y * y * sin(4 * L0) - 1.25 * e * e * sin(2 * M))) / RAD;
  return { decl, eot, lambda: mod(lambda, 360), r, eps };
}

/** The sun's height above the horizon, degrees, without refraction. */
export function sunHeight(t: number, lat: number, lon: number): number {
  const { decl, eot } = sunAt(t);
  const minutes = mod(t, DAY) / 60_000;
  const hourAngle = (minutes + eot + 4 * lon) / 4 - 180;
  const c = sin(lat) * sin(decl) + cos(lat) * cos(decl) * cos(hourAngle);
  return 90 - Math.acos(Math.max(-1, Math.min(1, c))) / RAD;
}

/** Solar noon nearest an instant: the hour angle at zero. */
export function solarNoon(near: number, lon: number): number {
  const day = Math.floor(near / DAY) * DAY;
  let t = day + (720 - 4 * lon) * 60_000;
  for (let i = 0; i < 3; i++) t = day + (720 - 4 * lon - sunAt(t).eot) * 60_000;
  // The noon of the day `near` is in, not of the day before or after.
  while (t - near > DAY / 2) t -= DAY;
  while (near - t > DAY / 2) t += DAY;
  return t;
}

/** Where f crosses `level` between a and b, f monotonic between them (to the millisecond). */
function bisect(f: (t: number) => number, a: number, b: number, level: number): number {
  let fa = f(a) - level;
  for (let i = 0; i < 40 && b - a > 500; i++) {
    const m = (a + b) / 2;
    const fm = f(m) - level;
    if (fa <= 0 === fm <= 0) {
      a = m;
      fa = fm;
    } else b = m;
  }
  return Math.round((a + b) / 2);
}

/** A line crossed on one side of noon: its time, or why not. */
export type Crossing = number | 'above' | 'below';

export interface Band {
  /** The time it begins, or null when it's already on at the side's start (or end). */
  from: number | null;
  to: number | null;
}

export interface SunDay {
  noon: number;
  /** The height at noon and at the low point, degrees. */
  high: number;
  low: number;
  rise: Crossing;
  set: Crossing;
  /** Up the whole day ('day'), down ('night'), or neither. */
  polar: 'day' | 'night' | null;
  /** Milliseconds between rise and set (24 h in the polar day, 0 in the night). */
  length: number;
  dawn: { civil: Crossing; nautical: Crossing; astronomical: Crossing };
  dusk: { civil: Crossing; nautical: Crossing; astronomical: Crossing };
  golden: { morning: Band | null; evening: Band | null };
  blue: { morning: Band | null; evening: Band | null };
}

export const RISE = -0.833;
export const LINES = { civil: -6, nautical: -12, astronomical: -18 } as const;
export const GOLDEN = [-4, 6] as const;
export const BLUE = [-6, -4] as const;

/** The sun on the day whose noon is nearest `near` (pass the local day's midday). */
export function sunDay(near: number, lat: number, lon: number): SunDay {
  const f = (t: number) => sunHeight(t, lat, lon);
  const noon = solarNoon(near, lon);
  const start = noon - DAY / 2;
  const end = noon + DAY / 2;
  const high = f(noon);
  const lowM = f(start);
  const lowE = f(end);
  const morning = (level: number): Crossing => (high < level ? 'below' : lowM >= level ? 'above' : bisect(f, start, noon, level));
  const evening = (level: number): Crossing => (high < level ? 'below' : lowE >= level ? 'above' : bisect(f, noon, end, level));
  const band = ([lo, hi]: readonly [number, number], side: 'm' | 'e'): Band | null => {
    const low = side === 'm' ? lowM : lowE;
    if (high < lo || low > hi) return null;
    const at = side === 'm' ? morning : evening;
    if (side === 'm') return { from: low < lo ? (at(lo) as number) : null, to: high > hi ? (at(hi) as number) : null };
    return { from: high > hi ? (at(hi) as number) : null, to: low < lo ? (at(lo) as number) : null };
  };
  const rise = morning(RISE);
  const set = evening(RISE);
  const polar = high < RISE ? 'night' : Math.min(lowM, lowE) >= RISE ? 'day' : null;
  let length = 0;
  if (typeof rise === 'number' && typeof set === 'number') length = set - rise;
  else if (polar === 'day') length = DAY;
  else if (rise === 'above' && typeof set === 'number') length = set - start;
  else if (typeof rise === 'number' && set === 'above') length = end - rise;
  return {
    noon,
    high,
    low: Math.min(lowM, lowE),
    rise,
    set,
    polar,
    length,
    dawn: { civil: morning(LINES.civil), nautical: morning(LINES.nautical), astronomical: morning(LINES.astronomical) },
    dusk: { civil: evening(LINES.civil), nautical: evening(LINES.nautical), astronomical: evening(LINES.astronomical) },
    golden: { morning: band(GOLDEN, 'm'), evening: band(GOLDEN, 'e') },
    blue: { morning: band(BLUE, 'm'), evening: band(BLUE, 'e') },
  };
}

// ── The moon ─────────────────────────────────────────────────────────────────────────────────

// Meeus table 47.A: D, M, M′, F, then the longitude (1e-6 °) and distance (1e-3 km) coefficients.
const LR: [number, number, number, number, number, number][] = [
  [0, 0, 1, 0, 6288774, -20905355],
  [2, 0, -1, 0, 1274027, -3699111],
  [2, 0, 0, 0, 658314, -2955968],
  [0, 0, 2, 0, 213618, -569925],
  [0, 1, 0, 0, -185116, 48888],
  [0, 0, 0, 2, -114332, -3149],
  [2, 0, -2, 0, 58793, 246158],
  [2, -1, -1, 0, 57066, -152138],
  [2, 0, 1, 0, 53322, -170733],
  [2, -1, 0, 0, 45758, -204586],
  [0, 1, -1, 0, -40923, -129620],
  [1, 0, 0, 0, -34720, 108743],
  [0, 1, 1, 0, -30383, 104755],
  [2, 0, 0, -2, 15327, 10321],
  [0, 0, 1, 2, -12528, 0],
  [0, 0, 1, -2, 10980, 79661],
  [4, 0, -1, 0, 10675, -34782],
  [0, 0, 3, 0, 10034, -23210],
  [4, 0, -2, 0, 8548, -21636],
  [2, 1, -1, 0, -7888, 24208],
  [2, 1, 0, 0, -6766, 30824],
  [1, 0, -1, 0, -5163, -8379],
  [1, 1, 0, 0, 4987, -16675],
  [2, -1, 1, 0, 4036, -12831],
  [2, 0, 2, 0, 3994, -10445],
  [4, 0, 0, 0, 3861, -11650],
  [2, 0, -3, 0, 3665, 14403],
  [0, 1, -2, 0, -2689, -7003],
  [2, 0, -1, 2, -2602, 0],
  [2, -1, -2, 0, 2390, 10056],
  [1, 0, 1, 0, -2348, 6322],
  [2, -2, 0, 0, 2236, -9884],
  [0, 1, 2, 0, -2120, 5751],
  [0, 2, 0, 0, -2069, 0],
  [2, -2, -1, 0, 2048, -4950],
  [2, 0, 1, -2, -1773, 4130],
  [2, 0, 0, 2, -1595, 0],
  [4, -1, -1, 0, 1215, -3958],
  [0, 0, 2, 2, -1110, 0],
  [3, 0, -1, 0, -892, 3258],
  [2, 1, 1, 0, -810, 2616],
  [4, -1, -2, 0, 759, -1897],
  [0, 2, -1, 0, -713, -2117],
  [2, 2, -1, 0, -700, 2354],
  [2, 1, -2, 0, 691, 0],
  [2, -1, 0, -2, 596, 0],
  [4, 0, 1, 0, 549, -1423],
  [0, 0, 4, 0, 537, -1117],
  [4, -1, 0, 0, 520, -1571],
  [1, 0, -2, 0, -487, -1739],
];

// Meeus table 47.B: D, M, M′, F, then the latitude coefficient (1e-6 °).
const B: [number, number, number, number, number][] = [
  [0, 0, 0, 1, 5128122],
  [0, 0, 1, 1, 280602],
  [0, 0, 1, -1, 277693],
  [2, 0, 0, -1, 173237],
  [2, 0, -1, 1, 55413],
  [2, 0, -1, -1, 46271],
  [2, 0, 0, 1, 32573],
  [0, 0, 2, 1, 17198],
  [2, 0, 1, -1, 9266],
  [0, 0, 2, -1, 8822],
  [2, -1, 0, -1, 8216],
  [2, 0, -2, -1, 4324],
  [2, 0, 1, 1, 4200],
  [2, 1, 0, -1, -3359],
  [2, -1, -1, 1, 2463],
  [2, -1, 0, 1, 2211],
  [2, -1, -1, -1, 2065],
  [0, 1, -1, -1, -1870],
  [4, 0, -1, -1, 1828],
  [0, 1, 0, 1, -1794],
  [0, 0, 0, 3, -1749],
  [0, 1, -1, 1, -1565],
  [1, 0, 0, 1, -1491],
  [0, 1, 1, 1, -1475],
  [0, 1, 1, -1, -1410],
  [0, 1, 0, -1, -1344],
  [1, 0, 0, -1, -1335],
  [0, 0, 3, 1, 1107],
  [4, 0, 0, -1, 1021],
  [4, 0, -1, 1, 833],
];

export interface MoonPlace {
  /** Apparent ecliptic longitude and latitude, degrees. */
  lambda: number;
  beta: number;
  /** Distance from the earth's centre, km. */
  dist: number;
}

/** The moon for Julian centuries of terrestrial time since J2000. */
export function moonEcliptic(T: number): Omit<MoonPlace, 'lambda'> & { lambda: number; geometric: number } {
  const Lp = mod(218.3164477 + 481267.88123421 * T - 0.0015786 * T * T + (T * T * T) / 538841 - (T * T * T * T) / 65194000, 360);
  const D = mod(297.8501921 + 445267.1114034 * T - 0.0018819 * T * T + (T * T * T) / 545868 - (T * T * T * T) / 113065000, 360);
  const M = mod(357.5291092 + 35999.0502909 * T - 0.0001536 * T * T + (T * T * T) / 24490000, 360);
  const Mp = mod(134.9633964 + 477198.8675055 * T + 0.0087414 * T * T + (T * T * T) / 69699 - (T * T * T * T) / 14712000, 360);
  const F = mod(93.272095 + 483202.0175233 * T - 0.0036539 * T * T - (T * T * T) / 3526000 + (T * T * T * T) / 863310000, 360);
  const A1 = 119.75 + 131.849 * T;
  const A2 = 53.09 + 479264.29 * T;
  const A3 = 313.45 + 481266.484 * T;
  const E = 1 - 0.002516 * T - 0.0000074 * T * T;
  let sl = 0;
  let sr = 0;
  for (const [d, m, mp, f, l, r] of LR) {
    const arg = d * D + m * M + mp * Mp + f * F;
    const e = m === 0 ? 1 : Math.abs(m) === 1 ? E : E * E;
    sl += l * e * sin(arg);
    sr += r * e * cos(arg);
  }
  let sb = 0;
  for (const [d, m, mp, f, b] of B) {
    const e = m === 0 ? 1 : Math.abs(m) === 1 ? E : E * E;
    sb += b * e * sin(d * D + m * M + mp * Mp + f * F);
  }
  sl += 3958 * sin(A1) + 1962 * sin(Lp - F) + 318 * sin(A2);
  sb += -2235 * sin(Lp) + 382 * sin(A3) + 175 * sin(A1 - F) + 175 * sin(A1 + F) + 127 * sin(Lp - Mp) - 115 * sin(Lp + Mp);
  const geometric = mod(Lp + sl / 1e6, 360);
  // Nutation in longitude, its main term: the sun's apparent longitude has it too.
  const omega = 125.04452 - 1934.136261 * T;
  return { geometric, lambda: mod(geometric - 0.00478 * sin(omega), 360), beta: sb / 1e6, dist: 385000.56 + sr / 1000 };
}

export function moonAt(t: number): MoonPlace {
  const T = (julian(t + deltaT(t) * 1000) - 2451545) / 36525;
  const { lambda, beta, dist } = moonEcliptic(T);
  return { lambda, beta, dist };
}

/** Greenwich mean sidereal time, degrees. */
function sidereal(t: number): number {
  const jd = julian(t);
  const T = (jd - 2451545) / 36525;
  return mod(280.46061837 + 360.98564736629 * (jd - 2451545) + 0.000387933 * T * T - (T * T * T) / 38710000, 360);
}

/** The moon's height above the horizon from the earth's centre, degrees, and the line for its rise. */
export function moonHeight(t: number, lat: number, lon: number): { h: number; line: number } {
  const { lambda, beta, dist } = moonAt(t);
  const eps = sunAt(t).eps;
  const ra = Math.atan2(sin(lambda) * cos(eps) - Math.tan(beta * RAD) * sin(eps), cos(lambda)) / RAD;
  const dec = Math.asin(sin(beta) * cos(eps) + cos(beta) * sin(eps) * sin(lambda)) / RAD;
  const H = sidereal(t) + lon - ra;
  const h = Math.asin(sin(lat) * sin(dec) + cos(lat) * cos(dec) * cos(H)) / RAD;
  const parallax = Math.asin(6378.14 / dist) / RAD;
  return { h, line: 0.7275 * parallax - 0.5667 };
}

export interface MoonRise {
  rise: number | null;
  set: number | null;
  /** No rise and no set: up or down the whole time. */
  always: 'up' | 'down' | null;
}

/** Moonrise and moonset between two instants (a local day). */
export function moonRise(from: number, to: number, lat: number, lon: number): MoonRise {
  const f = (t: number) => {
    const m = moonHeight(t, lat, lon);
    return m.h - m.line;
  };
  const STEP = 10 * 60_000;
  let rise: number | null = null;
  let set: number | null = null;
  let a = from;
  let fa = f(a);
  const first = fa;
  while (a < to) {
    const b = Math.min(to, a + STEP);
    const fb = f(b);
    if (fa < 0 && fb >= 0 && rise === null) rise = bisect(f, a, b, 0);
    else if (fa >= 0 && fb < 0 && set === null) set = bisect(f, a, b, 0);
    a = b;
    fa = fb;
  }
  return { rise, set, always: rise === null && set === null ? (first >= 0 ? 'up' : 'down') : null };
}

/** The moon's elongation from the sun along the ecliptic, 0 at new moon, 180 at full. */
export function elongation(t: number): number {
  return mod(moonAt(t).lambda - sunAt(t).lambda, 360);
}

export type PhaseName = 'new' | 'waxingCrescent' | 'firstQuarter' | 'waxingGibbous' | 'full' | 'waningGibbous' | 'lastQuarter' | 'waningCrescent';

export interface Phase {
  /** The lit part of the disc, 0 to 1. */
  lit: number;
  /** 0 new, 90 first quarter, 180 full, 270 last quarter. */
  angle: number;
  waxing: boolean;
  /** Days since the last new moon. */
  age: number;
}

export function phase(t: number): Phase {
  const m = moonAt(t);
  const s = sunAt(t);
  const psi = Math.acos(cos(m.beta) * cos(m.lambda - s.lambda));
  const R = s.r * 149_597_870.7;
  const i = Math.atan2(R * Math.sin(psi), m.dist - R * Math.cos(psi));
  const angle = mod(m.lambda - s.lambda, 360);
  const last = phaseTime(t, 0, -1);
  return { lit: (1 + Math.cos(i)) / 2, angle, waxing: angle < 180, age: (t - last) / DAY };
}

/**
 * When the elongation next reaches `target` (0, 90, 180, 270) after `t` (dir 1) or last did
 * before it (dir −1). It grows about 12° a day, so stepping by half days never skips it.
 */
export function phaseTime(t: number, target: number, dir: 1 | -1 = 1): number {
  const g = (x: number) => mod(elongation(x) - target + 180, 360) - 180;
  const STEP = DAY / 2;
  let a = t;
  let ga = g(a);
  for (let i = 0; i < 70; i++) {
    const b = a + dir * STEP;
    const gb = g(b);
    // A sign change from below to above zero (forwards), with no wrap between them.
    const [lo, hi, glo, ghi] = dir === 1 ? [a, b, ga, gb] : [b, a, gb, ga];
    if (glo < 0 && ghi >= 0 && ghi - glo < 90) {
      let x = lo;
      let y = hi;
      for (let k = 0; k < 40 && y - x > 1000; k++) {
        const mid = (x + y) / 2;
        if (g(mid) < 0) x = mid;
        else y = mid;
      }
      return Math.round((x + y) / 2);
    }
    a = b;
    ga = gb;
  }
  return NaN;
}

export const PRINCIPAL: { name: PhaseName; angle: number }[] = [
  { name: 'new', angle: 0 },
  { name: 'firstQuarter', angle: 90 },
  { name: 'full', angle: 180 },
  { name: 'lastQuarter', angle: 270 },
];

/** The phase's name for a day: a principal phase if it happens that day, else the stretch it's in. */
export function phaseName(dayStart: number, dayEnd: number, p: Phase): { name: PhaseName; at: number | null } {
  for (const q of PRINCIPAL) {
    const at = phaseTime(dayStart, q.angle, 1);
    if (at < dayEnd) return { name: q.name, at };
  }
  const a = p.angle;
  return { name: a < 90 ? 'waxingCrescent' : a < 180 ? 'waxingGibbous' : a < 270 ? 'waningGibbous' : 'waningCrescent', at: null };
}

/** The next new moon, first quarter, full moon and last quarter after an instant, in time order. */
export function nextPhases(t: number): { name: PhaseName; at: number }[] {
  return PRINCIPAL.map((q) => ({ name: q.name, at: phaseTime(t, q.angle, 1) })).sort((a, b) => a.at - b.at);
}

// ── The curve ────────────────────────────────────────────────────────────────────────────────

/** The sun's and the moon's height through a span, `n` + 1 points. */
export function curve(from: number, to: number, lat: number, lon: number, n = 144): { t: number; sun: number; moon: number }[] {
  const out: { t: number; sun: number; moon: number }[] = [];
  for (let i = 0; i <= n; i++) {
    const t = from + ((to - from) * i) / n;
    const m = moonHeight(t, lat, lon);
    out.push({ t, sun: sunHeight(t, lat, lon), moon: m.h });
  }
  return out;
}

export { DAY, HOUR };
