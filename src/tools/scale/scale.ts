// What Colour scale does with one colour: an OKLCH ramp from 50 to 950, each step brought into sRGB
// (and Display P3) the CSS Color 4 way, its contrast on white and black (WCAG 2 and APCA), and the
// ramp written out as CSS, Tailwind and design tokens. Plain TypeScript with erasable types and no
// DOM, so the tests run it in node. Reading a colour and WCAG 2 come from Colours (colours.ts).
//
// - Lightness: Tailwind's steps (between its red and blue), stretched so the colour's own step lands
//   exactly on its lightness: the lighter steps keep their share of the way to white, the darker
//   ones their share of the way to black.
// - Chroma: the most a step can have rises from white to the middle and falls again toward black
//   (Tailwind's 50 holds about a twentieth of its 500, its 950 about two fifths). The colour's own
//   chroma says how strong the ramp is at its step; every step then follows the envelope, and
//   whatever a screen can't show is taken back by the gamut mapping.
// - Hue: kept; optionally a slight turn, the lights toward yellow and the darks toward red or
//   violet, whichever is nearer (the way Tailwind's yellows darken to amber and its blues to indigo).

import { contrast, ratioText, linearToOklab, oklabToLinear, oklabToOklch, oklchToOklab, oklchOf, toLinear, fromLinear, toHex, round, type Rgb } from '../colours/colours.ts';

export const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;
export type Step = (typeof STEPS)[number];

/** Each step's lightness (OKLCH L, 0–1) before the colour stretches it. */
export const LIGHTNESS = [0.971, 0.934, 0.884, 0.808, 0.705, 0.63, 0.561, 0.497, 0.434, 0.388, 0.27];

type Vec = [number, number, number];

// ── Colour spaces: linear sRGB ↔ XYZ (D65) ↔ linear Display P3 (CSS Color 4's matrices) ─────────

const SRGB_TO_XYZ: Vec[] = [
  [0.41239079926595934, 0.357584339383878, 0.1804807884018343],
  [0.21263900587151027, 0.715168678767756, 0.07219231536073371],
  [0.01933081871559182, 0.11919477979462598, 0.9505321522496607],
];
const XYZ_TO_SRGB: Vec[] = [
  [3.2409699419045226, -1.537383177570094, -0.4986107602930034],
  [-0.9692436362808796, 1.8759675015077202, 0.04155505740717559],
  [0.05563007969699366, -0.20397695888897652, 1.0569715142428786],
];
const P3_TO_XYZ: Vec[] = [
  [0.4865709486482162, 0.26566769316909306, 0.1982172852343625],
  [0.2289745640697488, 0.6917385218365064, 0.079286914093745],
  [0, 0.04511338185890264, 1.043944368900976],
];
const XYZ_TO_P3: Vec[] = [
  [2.4934969119414254, -0.9313836179191239, -0.40271078445071684],
  [-0.8294889695615747, 1.7626640603183463, 0.023624685841943577],
  [0.03584583024378447, -0.07617238926804182, 0.9568845240076872],
];

const mul = (m: Vec[], v: Vec): Vec => m.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]) as Vec;

export type Gamut = 'srgb' | 'p3';

/** OKLCH (L 0–1, C, H degrees) to the gamut's gamma-encoded RGB (0–1, maybe outside). */
export function oklchToRgb(lch: Vec, gamut: Gamut): Vec {
  const lin = oklabToLinear(oklchToOklab(lch));
  const out = gamut === 'srgb' ? lin : mul(XYZ_TO_P3, mul(SRGB_TO_XYZ, lin));
  return out.map(fromLinear) as Vec;
}

/** The gamut's gamma-encoded RGB (0–1) to OKLCH. */
export function rgbToOklch(rgb: Vec, gamut: Gamut): Vec {
  const lin = rgb.map(toLinear) as Vec;
  const s = gamut === 'srgb' ? lin : mul(XYZ_TO_SRGB, mul(P3_TO_XYZ, lin));
  return oklabToOklch(linearToOklab(s));
}

/** Inside the gamut, to within what rounding to 8 bits can't see. */
const inside = (rgb: Vec) => rgb.every((c) => c >= -0.0001 && c <= 1.0001);
const clip = (rgb: Vec) => rgb.map((c) => Math.min(1, Math.max(0, c))) as Vec;

/** Distance in OKLab, as CSS Color 4's gamut mapping measures it. */
export function deltaEOK(a: Vec, b: Vec): number {
  const [l1, a1, b1] = oklchToOklab(a);
  const [l2, a2, b2] = oklchToOklab(b);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}

/**
 * A colour brought into a gamut the CSS Color 4 way: lightness and hue kept, chroma lowered by a
 * binary search until clipping what's left changes it by less than a just-noticeable difference
 * (0.02 in OKLab). Returns the gamut's RGB (0–1) and whether anything was taken.
 */
export function gamutMap(lch: Vec, gamut: Gamut): { rgb: Vec; mapped: boolean } {
  const [L, C, H] = lch;
  if (L >= 1) return { rgb: [1, 1, 1], mapped: C > 0.0001 };
  if (L <= 0) return { rgb: [0, 0, 0], mapped: C > 0.0001 };
  const origin = oklchToRgb(lch, gamut);
  if (inside(origin)) return { rgb: clip(origin), mapped: false };
  const JND = 0.02;
  const EPSILON = 0.0001;
  let clipped = clip(origin);
  if (deltaEOK(rgbToOklch(clipped, gamut), lch) < JND) return { rgb: clipped, mapped: true };
  let min = 0;
  let max = C;
  let minInGamut = true;
  while (max - min > EPSILON) {
    const chroma = (min + max) / 2;
    const current: Vec = [L, chroma, H];
    const rgb = oklchToRgb(current, gamut);
    if (minInGamut && inside(rgb)) {
      min = chroma;
      continue;
    }
    clipped = clip(rgb);
    const E = deltaEOK(rgbToOklch(clipped, gamut), current);
    if (E < JND) {
      if (JND - E < EPSILON) break;
      minInGamut = false;
      min = chroma;
    } else max = chroma;
  }
  return { rgb: clipped, mapped: true };
}

// ── APCA (0.0.98G-4g, the W3 version) ─────────────────────────────────────────────────────

/** A colour's screen luminance as APCA estimates it (a simple 2.4 power, 8-bit values). */
export function apcaY(c: Rgb): number {
  const ch = (v: number) => (Math.round(Math.min(1, Math.max(0, v)) * 255) / 255) ** 2.4;
  return 0.2126729 * ch(c.r) + 0.7151522 * ch(c.g) + 0.072175 * ch(c.b);
}

/** APCA's lightness contrast Lc of text on a background: positive for dark on light, negative the other way. */
export function apca(text: Rgb, background: Rgb): number {
  const soft = (y: number) => (y > 0.022 ? y : y + (0.022 - y) ** 1.414);
  const t = soft(apcaY(text));
  const b = soft(apcaY(background));
  if (Math.abs(b - t) < 0.0005) return 0;
  if (b > t) {
    const s = (b ** 0.56 - t ** 0.57) * 1.14;
    return s < 0.1 ? 0 : (s - 0.027) * 100;
  }
  const s = (b ** 0.65 - t ** 0.62) * 1.14;
  return s > -0.1 ? 0 : (s + 0.027) * 100;
}

// ── The ramp ───────────────────────────────────────────────────────────────────────────

/** Where the colour goes: the step nearest its lightness, or one chosen. */
export type Anchor = 'nearest' | Step;

export interface Options {
  anchor: Anchor;
  /** Lights a little toward yellow, darks toward red or violet. */
  hueShift: boolean;
}

export interface Shade {
  step: Step;
  /** The colour itself sits on this step. */
  own: boolean;
  /** In sRGB, as OKLCH (L 0–1). */
  oklch: Vec;
  hex: string;
  rgb: Rgb;
  /** Chroma was lowered to fit sRGB. */
  mapped: boolean;
  /** The same step brought into Display P3 instead (more chroma where a screen has it). */
  p3: Vec;
  p3Oklch: Vec;
  /** Text in this colour on white and on black. */
  onWhite: { ratio: number; lc: number };
  onBlack: { ratio: number; lc: number };
}

const WHITE: Rgb = { r: 1, g: 1, b: 1, alpha: 1 };
const BLACK: Rgb = { r: 0, g: 0, b: 0, alpha: 1 };

/** The middle of the ramp, where a hue holds its most chroma. */
const PEAK_L = 0.6;
/** How much of the peak chroma a lightness can hold. */
export function envelope(L: number): number {
  if (L >= PEAK_L) return Math.max(0, (1 - L) / (1 - PEAK_L));
  return Math.max(0, L / PEAK_L) ** 0.9;
}

/** The step the colour is nearest in lightness. */
export function nearestStep(L: number): Step {
  let best = 0;
  for (let i = 1; i < LIGHTNESS.length; i++) if (Math.abs(LIGHTNESS[i] - L) < Math.abs(LIGHTNESS[best] - L)) best = i;
  return STEPS[best];
}

/** Each step's lightness, stretched so `index` lands on L. */
export function lightnesses(L: number, index: number): number[] {
  const t = LIGHTNESS[index];
  return LIGHTNESS.map((s, i) => {
    if (i === index) return L;
    if (i < index) return 1 - ((1 - s) * (1 - L)) / (1 - t);
    return (s * L) / t;
  });
}

/** Turns a hue up to `most` degrees toward `target`, the short way round. */
function turnToward(hue: number, target: number, most: number): number {
  const diff = ((target - hue + 540) % 360) - 180;
  const by = Math.sign(diff) * Math.min(Math.abs(diff), most);
  return (hue + by + 360) % 360;
}

const HUE_SHIFT = 8;
const MAX_CHROMA = 0.37;

export function scale(colour: Rgb, options: Options): Shade[] {
  const [L0, C0, H0] = oklchOf(colour);
  const step = options.anchor === 'nearest' ? nearestStep(L0) : options.anchor;
  const index = STEPS.indexOf(step);
  const Ls = lightnesses(L0, index);
  // The ramp's strength at its middle, from the colour's chroma where it sits (never weaker than it).
  const peak = C0 < 0.0005 ? 0 : Math.max(C0, Math.min(MAX_CHROMA, C0 / Math.max(envelope(L0), 0.05)));
  return STEPS.map((s, i) => {
    const own = i === index;
    const L = Ls[i];
    let C = own ? C0 : peak * envelope(L);
    let H = H0;
    if (!own && options.hueShift && C > 0.0005) {
      const share = i < index ? (L - L0) / Math.max(1e-6, 1 - L0) : (L0 - L) / Math.max(1e-6, L0);
      const dark = Math.abs(((25 - H0 + 540) % 360) - 180) <= Math.abs(((270 - H0 + 540) % 360) - 180) ? 25 : 270;
      H = turnToward(H0, i < index ? 95 : dark, HUE_SHIFT * Math.min(1, Math.max(0, share)));
    }
    if (C < 0.0005) {
      C = 0;
      H = 0;
    }
    const wanted: Vec = [L, C, H];
    // The colour's own step is the colour, byte for byte.
    const srgb = own ? { rgb: [colour.r, colour.g, colour.b] as Vec, mapped: false } : gamutMap(wanted, 'srgb');
    const p3 = gamutMap(own ? oklchOf(colour) : wanted, 'p3');
    const rgb: Rgb = { r: srgb.rgb[0], g: srgb.rgb[1], b: srgb.rgb[2], alpha: 1 };
    const oklch = oklchOf(rgb);
    return {
      step: s,
      own,
      oklch: oklch[1] < 0.0005 ? [oklch[0], 0, 0] : oklch,
      hex: toHex(rgb),
      rgb,
      mapped: srgb.mapped,
      p3: p3.rgb,
      p3Oklch: rgbToOklch(p3.rgb, 'p3'),
      onWhite: { ratio: contrast(rgb, WHITE), lc: apca(rgb, WHITE) },
      onBlack: { ratio: contrast(rgb, BLACK), lc: apca(rgb, BLACK) },
    };
  });
}

/** WCAG 2's AA for body text. */
export const AA = 4.5;
export const passesAA = (ratio: number) => ratio >= AA;

// ── Writing it out ─────────────────────────────────────────────────────────────────────

/** A name that works as a CSS custom property's and a Tailwind colour's: brand, brand-blue. */
export function tokenName(typed: string): string {
  const name = typed
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ß/g, 'ss')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return /^[a-z]/.test(name) ? name : name ? `c-${name}` : 'brand';
}

/** oklch(63.7% 0.237 25.3) */
export function oklchText([L, C, H]: Vec): string {
  return `oklch(${round(L * 100, 1)}% ${round(C, 3)} ${C < 0.0005 ? 0 : round(H, 1)})`;
}

/** color(display-p3 0.9175 0.2003 0.1386) */
export function p3Text(rgb: Vec): string {
  return `color(display-p3 ${rgb.map((c) => round(Math.min(1, Math.max(0, c)), 4)).join(' ')})`;
}

/** The P3 version holds visibly more chroma than the sRGB one (worth a rule of its own). */
export const widerInP3 = (s: Shade) => s.p3Oklch[1] - s.oklch[1] > 0.004;

/** Custom properties: hex for every browser, oklch() where it's understood, wider on P3 screens. */
export function toCss(shades: Shade[], name: string): string {
  const v = (s: Shade) => `--${name}-${s.step}`;
  const wide = shades.filter(widerInP3);
  const lines = [
    ':root {',
    ...shades.map((s) => `  ${v(s)}: ${s.hex};`),
    '}',
    '',
    '@supports (color: oklch(0% 0 0)) {',
    '  :root {',
    ...shades.map((s) => `    ${v(s)}: ${oklchText(s.oklch)};`),
    '  }',
  ];
  if (wide.length) lines.push('', '  @media (color-gamut: p3) {', '    :root {', ...wide.map((s) => `      ${v(s)}: ${oklchText(s.p3Oklch)};`), '    }', '  }');
  lines.push('}');
  return `${lines.join('\n')}\n`;
}

/** Tailwind v4: the theme's colour variables, in OKLCH (the P3 version: Tailwind leaves the rest to the browser). */
export function toTailwind4(shades: Shade[], name: string): string {
  return `@theme {\n${shades.map((s) => `  --color-${name}-${s.step}: ${oklchText(widerInP3(s) ? s.p3Oklch : s.oklch)};`).join('\n')}\n}\n`;
}

/** Tailwind v3: tailwind.config.js's colours, in hex. */
export function toTailwind3(shades: Shade[], name: string): string {
  const key = /^[a-z_$][a-z0-9_$]*$/i.test(name) ? name : `'${name}'`;
  return [
    'module.exports = {',
    '  theme: {',
    '    extend: {',
    '      colors: {',
    `        ${key}: {`,
    ...shades.map((s) => `          ${s.step}: '${s.hex}',`),
    '        },',
    '      },',
    '    },',
    '  },',
    '};',
    '',
  ].join('\n');
}

/** Design tokens (the W3C format): each step a colour in OKLCH with its hex. */
export function toTokens(shades: Shade[], name: string): string {
  const steps: Record<string, unknown> = {};
  for (const s of shades) {
    const [L, C, H] = s.oklch;
    steps[String(s.step)] = {
      $type: 'color',
      $value: { colorSpace: 'oklch', components: [Number(round(L, 4)), Number(round(C, 4)), C < 0.0005 ? 0 : Number(round(H, 2))], hex: s.hex },
    };
  }
  return `${JSON.stringify({ [name]: steps }, null, 2)}\n`;
}

export { ratioText };
