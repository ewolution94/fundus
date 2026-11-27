// What Make a QR code writes and reads. Plain TypeScript with erasable types, tested in node (a code
// made here is read back with jsQR in the tests).
//
// Making: the payloads phones understand (a link; guest Wi-Fi as `WIFI:T:WPA;S:…;P:…;H:true;;`, the
// format both iOS's and Android's cameras join from; a contact as a vCard 3.0), encoded by uqr with a
// quiet zone of four modules, drawn as one SVG path and as crisp pixels, in a look of its own if
// wanted (below: dot and corner shapes, a logo in the middle).
// Reading: what a scanned code says, sorted into a link, a Wi-Fi network, a contact or plain text.
// Nothing is ever opened: the tool shows it and offers Copy.

import { encode } from 'uqr';

export type Ecc = 'L' | 'M' | 'Q' | 'H';
export type Auth = 'WPA' | 'WEP' | 'nopass';

/** The quiet zone the standard asks for, in modules. */
export const QUIET = 4;

// ── Making ──────────────────────────────────────────────────────────────────────────────────

/** A link as typed: "example.com" gets its https://; a scheme someone wrote stays. */
export function link(input: string): string {
  const t = input.trim();
  if (!t) return '';
  if (/^[a-z][a-z0-9+.-]*:/i.test(t)) return t;
  return `https://${t}`;
}

/** Whether a link looks like one (a scheme and something after it, or a host with a dot). */
export function looksLikeLink(input: string): boolean {
  const t = input.trim();
  if (!t || /\s/.test(t)) return false;
  if (/^(https?|mailto|tel|sms|geo):\S+/i.test(t)) return true;
  return /^[^\s/:]+\.[a-z]{2,}(?:[/:?#]\S*)?$/i.test(t);
}

/** Wi-Fi fields escape \ ; , : and " with a backslash. */
export const wifiEscape = (s: string) => s.replace(/([\\;,:"])/g, '\\$1');

export interface Wifi {
  ssid: string;
  password: string;
  auth: Auth;
  hidden: boolean;
}

export function wifi({ ssid, password, auth, hidden }: Wifi): string {
  let out = `WIFI:T:${auth};S:${wifiEscape(ssid)};`;
  if (auth !== 'nopass') out += `P:${wifiEscape(password)};`;
  if (hidden) out += 'H:true;';
  return `${out};`;
}

/** vCard text values (RFC 2426) escape \ , ; and line breaks; a colon needs nothing. */
export const vEscape = (s: string) =>
  s
    .replace(/\\/g, '\\\\')
    .replace(/([,;])/g, '\\$1')
    .replace(/\r\n|\r|\n/g, '\\n');

export interface Contact {
  first: string;
  last: string;
  phone: string;
  email: string;
  org: string;
}

/** A vCard 3.0 with what was filled in; lines end in CRLF as the format asks. */
export function vcard({ first, last, phone, email, org }: Contact): string {
  const f = first.trim();
  const l = last.trim();
  const full = [f, l].filter(Boolean).join(' ') || org.trim();
  const lines = ['BEGIN:VCARD', 'VERSION:3.0', `N:${vEscape(l)};${vEscape(f)};;;`, `FN:${vEscape(full)}`];
  if (org.trim()) lines.push(`ORG:${vEscape(org.trim())}`);
  if (phone.trim()) lines.push(`TEL;TYPE=CELL:${vEscape(phone.trim())}`);
  if (email.trim()) lines.push(`EMAIL:${vEscape(email.trim())}`);
  lines.push('END:VCARD');
  return lines.join('\r\n');
}

/** A string without lone surrogates (uqr's UTF-8 step would throw on one): what the code holds. */
export const wellFormed = (s: string) => s.replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '�');

export interface Matrix {
  /** Modules per side, the quiet zone included. */
  size: number;
  /** true is dark. */
  modules: boolean[][];
  version: number;
}

export class TooLong extends Error {}

/** The code's modules with a four-module quiet zone; throws TooLong past what a QR code holds. */
export function matrix(text: string, ecc: Ecc): Matrix {
  try {
    const r = encode(wellFormed(text), { ecc, border: QUIET });
    return { size: r.size, modules: r.data, version: r.version };
  } catch (error) {
    throw new TooLong(String(error));
  }
}

/** The dark modules as one path, a row's run of modules per rectangle. */
export function svgPath(m: Matrix): string {
  const d: string[] = [];
  m.modules.forEach((row, y) => {
    for (let x = 0; x < row.length; ) {
      if (!row[x]) {
        x++;
        continue;
      }
      let run = 1;
      while (row[x + run]) run++;
      d.push(`M${x} ${y}h${run}v1h-${run}z`);
      x += run;
    }
  });
  return d.join('');
}

/** A standalone SVG file: black on white, the quiet zone white, `px` wide when printed or opened. */
export function svgFile(m: Matrix, px = 1024): string {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${m.size} ${m.size}" width="${px}" height="${px}" shape-rendering="crispEdges">`,
    `<rect width="${m.size}" height="${m.size}" fill="#ffffff"/>`,
    `<path d="${svgPath(m)}" fill="#000000"/>`,
    '</svg>',
    '',
  ].join('\n');
}

/** Pixels per module for a PNG about `target` pixels wide: whole pixels, so every edge is sharp. */
export const scaleFor = (size: number, target = 1000) => Math.max(4, Math.ceil(target / size));

/** The code as RGBA pixels, `scale` per module: what the PNG is made from (and what jsQR reads). */
export function pixels(m: Matrix, scale: number): { data: Uint8ClampedArray<ArrayBuffer>; width: number; height: number } {
  const width = m.size * scale;
  const data = new Uint8ClampedArray(width * width * 4).fill(255);
  for (let y = 0; y < m.size; y++) {
    for (let x = 0; x < m.size; x++) {
      if (!m.modules[y][x]) continue;
      for (let dy = 0; dy < scale; dy++) {
        const row = ((y * scale + dy) * width + x * scale) * 4;
        for (let dx = 0; dx < scale; dx++) {
          const i = row + dx * 4;
          data[i] = data[i + 1] = data[i + 2] = 0;
        }
      }
    }
  }
  return { data, width, height: width };
}

// ── The look ────────────────────────────────────────────────────────────────────────────────
//
// Black on white always (what a camera reads best), but the small modules can be squares, rounded
// (a lone module round, neighbours merged), round dots or lines joined across and down, and the three
// finder corners square, rounded or round; the alignment patterns follow the corners, drawn whole, as
// readers look for them that way. A logo in the middle clears the modules under it with half a
// module's margin and is at most 22 % of the code's width, so error correction H (30 %) restores
// what it covers. Everything is drawn from one list of shapes: the SVG's path, the canvas behind the
// PNG (the same path), and `raster` below, which the tests read back with jsQR.

export type Dots = 'square' | 'rounded' | 'dots' | 'lines';
export type Corners = 'square' | 'rounded' | 'round';

export interface Look {
  dots: Dots;
  corners: Corners;
  /** A logo in the middle: its modules are cleared. */
  logo: boolean;
  /** The logo's width over its height (1, a square, by default). */
  aspect?: number;
}

export const PLAIN: Look = { dots: 'square', corners: 'square', logo: false };

/** The logo's largest share of the code's width (the quiet zone not counted). */
export const LOGO_MAX = 0.22;

/** A rounded rectangle in module units: corners' radii top-left, top-right, bottom-right, bottom-left.
 *  `cut` takes it away from what's drawn before it (a finder's ring). */
export interface Shape {
  x: number;
  y: number;
  w: number;
  h: number;
  r: [number, number, number, number];
  cut?: boolean;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Odd numbers of modules, so the logo sits on the centre module: the largest up to v, the smallest from v. */
const oddDown = (v: number) => Math.max(3, Math.floor(v) % 2 ? Math.floor(v) : Math.floor(v) - 1);
const oddUp = (v: number) => (Math.ceil(v) % 2 ? Math.ceil(v) : Math.ceil(v) + 1);

/**
 * Where a logo goes: the modules cleared for it (`cols` and `rows`, inclusive, quiet zone included)
 * and its box inside, half a module in from the cleared edge. Its longer side is the largest even
 * number of modules within LOGO_MAX of the width; a wide or tall picture keeps its shape and clears
 * only the rows (or columns) it needs.
 */
export function logoArea(m: Matrix, aspect = 1): { cols: [number, number]; rows: [number, number]; box: Box } {
  const n = m.size - 2 * QUIET;
  const k = oddDown(LOGO_MAX * n + 1);
  const side = k - 1;
  const a = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  const kx = Math.min(k, oddUp((a >= 1 ? side : side * a) + 1));
  const ky = Math.min(k, oddUp((a >= 1 ? side / a : side) + 1));
  const mid = (m.size - 1) / 2;
  const cols: [number, number] = [mid - (kx - 1) / 2, mid + (kx - 1) / 2];
  const rows: [number, number] = [mid - (ky - 1) / 2, mid + (ky - 1) / 2];
  return { cols, rows, box: { x: cols[0] + 0.5, y: rows[0] + 0.5, w: kx - 1, h: ky - 1 } };
}

/** The three finder patterns' top-left modules (quiet zone included). */
const finders = (m: Matrix): [number, number][] => [
  [QUIET, QUIET],
  [m.size - QUIET - 7, QUIET],
  [QUIET, m.size - QUIET - 7],
];

/** The alignment patterns' centres (quiet zone included): every pair of the version's positions but
 *  the three under the finders (ISO/IEC 18004, annex E). */
export function alignments(m: Matrix): [number, number][] {
  const v = m.version;
  if (v < 2) return [];
  const count = Math.floor(v / 7) + 2;
  const step = v === 32 ? 26 : Math.ceil((v * 4 + 4) / (count * 2 - 2)) * 2;
  const last = v * 4 + 10;
  const at = [6];
  for (let p = last; at.length < count; p -= step) at.splice(1, 0, p);
  const out: [number, number][] = [];
  for (const y of at)
    for (const x of at) {
      if ((x === 6 && y === 6) || (x === 6 && y === last) || (x === last && y === 6)) continue;
      out.push([x + QUIET, y + QUIET]);
    }
  return out;
}

/** A finder's 7 × 7 or an alignment pattern's 5 × 5: drawn whole, in the corners' shape. */
function inPattern(m: Matrix, x: number, y: number, aligned: [number, number][]): boolean {
  return finders(m).some(([fx, fy]) => x >= fx && x < fx + 7 && y >= fy && y < fy + 7) || aligned.some(([cx, cy]) => Math.abs(x - cx) <= 2 && Math.abs(y - cy) <= 2);
}

const all = (r: number): [number, number, number, number] => [r, r, r, r];

/** Every shape the code is drawn with, in the order they're painted. */
export function shapes(m: Matrix, look: Look): Shape[] {
  const clear = look.logo ? logoArea(m, look.aspect) : null;
  const cleared = (x: number, y: number) => !!clear && x >= clear.cols[0] && x <= clear.cols[1] && y >= clear.rows[0] && y <= clear.rows[1];
  // An alignment pattern the logo reaches is left to the modules (and so cleared with them).
  const aligned = alignments(m).filter(([cx, cy]) => !clear || cx + 2 < clear.cols[0] || cx - 2 > clear.cols[1] || cy + 2 < clear.rows[0] || cy - 2 > clear.rows[1]);
  const dark = (x: number, y: number) => x >= 0 && y >= 0 && x < m.size && y < m.size && m.modules[y][x] && !inPattern(m, x, y, aligned) && !cleared(x, y);
  const out: Shape[] = [];

  if (look.dots === 'square') {
    // A row's run of modules per rectangle, as the plain code has always been drawn.
    for (let y = 0; y < m.size; y++)
      for (let x = 0; x < m.size; ) {
        if (!dark(x, y)) {
          x++;
          continue;
        }
        let run = 1;
        while (dark(x + run, y)) run++;
        out.push({ x, y, w: run, h: 1, r: all(0) });
        x += run;
      }
  } else if (look.dots === 'rounded') {
    // A corner is round where neither of the modules beside it is dark: a lone module is a circle,
    // two side by side a pill, a block keeps its inside corners.
    const R = 0.5;
    for (let y = 0; y < m.size; y++)
      for (let x = 0; x < m.size; x++) {
        if (!dark(x, y)) continue;
        const up = dark(x, y - 1);
        const down = dark(x, y + 1);
        const left = dark(x - 1, y);
        const right = dark(x + 1, y);
        out.push({ x, y, w: 1, h: 1, r: [up || left ? 0 : R, up || right ? 0 : R, down || right ? 0 : R, down || left ? 0 : R] });
      }
  } else if (look.dots === 'dots') {
    const R = 0.43;
    for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) if (dark(x, y)) out.push({ x: x + 0.5 - R, y: y + 0.5 - R, w: 2 * R, h: 2 * R, r: all(R) });
  } else {
    // Joined lines: each run across or down of two or more is one bar with round ends; a module on
    // its own is a dot of the bars' width.
    const T = 0.8;
    const e = (1 - T) / 2;
    const joined = new Set<number>();
    for (let y = 0; y < m.size; y++)
      for (let x = 0; x < m.size; ) {
        let run = 0;
        while (dark(x + run, y)) run++;
        if (run >= 2) {
          out.push({ x: x + e, y: y + e, w: run - 2 * e, h: T, r: all(T / 2) });
          for (let i = 0; i < run; i++) joined.add(y * m.size + x + i);
        }
        x += Math.max(1, run);
      }
    for (let x = 0; x < m.size; x++)
      for (let y = 0; y < m.size; ) {
        let run = 0;
        while (dark(x, y + run)) run++;
        if (run >= 2) {
          out.push({ x: x + e, y: y + e, w: T, h: run - 2 * e, r: all(T / 2) });
          for (let i = 0; i < run; i++) joined.add((y + i) * m.size + x);
        }
        y += Math.max(1, run);
      }
    for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) if (dark(x, y) && !joined.has(y * m.size + x)) out.push({ x: x + e, y: y + e, w: T, h: T, r: all(T / 2) });
  }

  // The finders: a ring seven modules across and the three-module eye inside it.
  const [outer, ring, eye] = look.corners === 'round' ? [3.5, 2.5, 1.5] : look.corners === 'rounded' ? [2.25, 1.25, 0.9] : [0, 0, 0];
  for (const [fx, fy] of finders(m)) {
    out.push({ x: fx, y: fy, w: 7, h: 7, r: all(outer) });
    out.push({ x: fx + 1, y: fy + 1, w: 5, h: 5, r: all(ring), cut: true });
    out.push({ x: fx + 2, y: fy + 2, w: 3, h: 3, r: all(eye) });
  }
  // The alignment patterns the same way, smaller: a reader looks for them whole.
  const [aOuter, aRing, aEye] = look.corners === 'round' ? [2.5, 1.5, 0.5] : look.corners === 'rounded' ? [1.5, 0.6, 0.3] : [0, 0, 0];
  for (const [cx, cy] of aligned) {
    out.push({ x: cx - 2, y: cy - 2, w: 5, h: 5, r: all(aOuter) });
    out.push({ x: cx - 1, y: cy - 1, w: 3, h: 3, r: all(aRing), cut: true });
    out.push({ x: cx, y: cy, w: 1, h: 1, r: all(aEye) });
  }
  return out;
}

const n2 = (v: number) => String(Math.round(v * 1000) / 1000);

/** One shape as a subpath: clockwise, or the other way round for a cut (so a nonzero fill leaves it out). */
function subpath({ x, y, w, h, r: [a, b, c, d], cut }: Shape): string {
  if (!a && !b && !c && !d && Number.isInteger(x + y + w + h) && !cut) return `M${x} ${y}h${w}v${h}h-${w}z`;
  const arc = (rad: number, tx: number, ty: number, sweep: number) => (rad ? `A${n2(rad)} ${n2(rad)} 0 0 ${sweep} ${n2(tx)} ${n2(ty)}` : '');
  if (!cut)
    return (
      `M${n2(x + a)} ${n2(y)}H${n2(x + w - b)}${arc(b, x + w, y + b, 1)}V${n2(y + h - c)}${arc(c, x + w - c, y + h, 1)}` +
      `H${n2(x + d)}${arc(d, x, y + h - d, 1)}V${n2(y + a)}${arc(a, x + a, y, 1)}Z`
    );
  return (
    `M${n2(x + a)} ${n2(y)}${arc(a, x, y + a, 0)}V${n2(y + h - d)}${arc(d, x + d, y + h, 0)}H${n2(x + w - c)}` +
    `${arc(c, x + w, y + h - c, 0)}V${n2(y + b)}${arc(b, x + w - b, y, 0)}Z`
  );
}

/** The dark parts as one path, filled nonzero: the preview's, the SVG file's and the canvas's. */
export const lookPath = (m: Matrix, look: Look) => shapes(m, look).map(subpath).join('');

/** Whether every edge is a module's edge, so the drawing can stay crisp. */
export const squareEdges = (look: Look) => look.dots === 'square' && look.corners === 'square';

/** The SVG file with a look and, optionally, a logo (a picture's address, a data: URL in the file). */
export function lookSvgFile(m: Matrix, look: Look, logo: string | null = null, px = 1024): string {
  if (squareEdges(look) && !look.logo) return svgFile(m, px);
  const box = look.logo && logo ? logoArea(m, look.aspect).box : null;
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg"${box ? ' xmlns:xlink="http://www.w3.org/1999/xlink"' : ''} viewBox="0 0 ${m.size} ${m.size}" width="${px}" height="${px}"${squareEdges(look) ? ' shape-rendering="crispEdges"' : ''}>`,
    `<rect width="${m.size}" height="${m.size}" fill="#ffffff"/>`,
    `<path d="${lookPath(m, look)}" fill="#000000"/>`,
    ...(box ? [`<image xlink:href="${logo}" x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" preserveAspectRatio="xMidYMid meet"/>`] : []),
    '</svg>',
    '',
  ].join('\n');
}

function inside({ x, y, w, h, r: [a, b, c, d] }: Shape, px: number, py: number): boolean {
  if (px < x || py < y || px > x + w || py > y + h) return false;
  const corner = (cx: number, cy: number, rad: number) => (px - cx) ** 2 + (py - cy) ** 2 <= rad * rad;
  if (a && px < x + a && py < y + a) return corner(x + a, y + a, a);
  if (b && px > x + w - b && py < y + b) return corner(x + w - b, y + b, b);
  if (c && px > x + w - c && py > y + h - c) return corner(x + w - c, y + h - c, c);
  if (d && px < x + d && py > y + h - d) return corner(x + d, y + h - d, d);
  return true;
}

/**
 * The look as RGBA pixels, `scale` per module, each pixel black or white by its centre (no smoothing):
 * what the tests read back with jsQR. `logo` paints the logo's box black, the hardest a logo can be.
 */
export function raster(m: Matrix, look: Look, scale: number, logo = false): { data: Uint8ClampedArray<ArrayBuffer>; width: number; height: number } {
  const width = m.size * scale;
  const data = new Uint8ClampedArray(width * width * 4).fill(255);
  const paint = (s: Shape, value: number) => {
    const x0 = Math.max(0, Math.floor(s.x * scale));
    const y0 = Math.max(0, Math.floor(s.y * scale));
    const x1 = Math.min(width, Math.ceil((s.x + s.w) * scale));
    const y1 = Math.min(width, Math.ceil((s.y + s.h) * scale));
    for (let py = y0; py < y1; py++)
      for (let px = x0; px < x1; px++) {
        if (!inside(s, (px + 0.5) / scale, (py + 0.5) / scale)) continue;
        const i = (py * width + px) * 4;
        data[i] = data[i + 1] = data[i + 2] = value;
      }
  };
  for (const s of shapes(m, look)) paint(s, s.cut ? 255 : 0);
  if (logo && look.logo) {
    const { box } = logoArea(m, look.aspect);
    paint({ ...box, r: all(0) }, 0);
  }
  return { data, width, height: width };
}

// ── Reading ─────────────────────────────────────────────────────────────────────────────────

export type Scanned =
  | { kind: 'link'; url: string }
  | ({ kind: 'wifi' } & Wifi)
  | { kind: 'contact'; fields: { key: 'name' | 'org' | 'phone' | 'email' | 'url' | 'address' | 'title' | 'note'; value: string }[] }
  | { kind: 'text'; text: string };

/** `KEY:value;` pairs with backslash escapes, as in WIFI: and MECARD: codes. */
function pairs(body: string): Map<string, string> {
  const out = new Map<string, string>();
  let key = '';
  let value = '';
  let inKey = true;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch === '\\' && i + 1 < body.length) {
      if (inKey) key += body[++i];
      else value += body[++i];
    } else if (inKey && ch === ':') inKey = false;
    else if (!inKey && ch === ';') {
      if (key) out.set(key.toUpperCase(), value);
      key = '';
      value = '';
      inKey = true;
    } else if (inKey) key += ch;
    else value += ch;
  }
  if (key && !inKey) out.set(key.toUpperCase(), value);
  return out;
}

export function parseWifi(text: string): Wifi | null {
  if (!/^WIFI:/i.test(text)) return null;
  const p = pairs(text.slice(5));
  if (!p.has('S')) return null;
  const t = (p.get('T') ?? '').toUpperCase();
  const auth: Auth = t === 'WEP' ? 'WEP' : t === '' || t === 'NOPASS' ? (p.get('P') ? 'WPA' : 'nopass') : 'WPA';
  // A quoted value ("…") is a hex-looking one written as text; the quotes aren't part of it.
  const unquote = (s: string) => (/^".*"$/.test(s) ? s.slice(1, -1) : s);
  return { ssid: unquote(p.get('S') ?? ''), password: unquote(p.get('P') ?? ''), auth, hidden: /^true$/i.test(p.get('H') ?? '') };
}

const vUnescape = (s: string) => s.replace(/\\([\\,;nN])/g, (_, c: string) => (c === 'n' || c === 'N' ? '\n' : c));

/** A vCard's or MECARD's fields worth showing, in a fixed order. */
export function parseContact(text: string): Extract<Scanned, { kind: 'contact' }>['fields'] | null {
  const fields: Extract<Scanned, { kind: 'contact' }>['fields'] = [];
  if (/^BEGIN:VCARD/i.test(text)) {
    // Unfold continuation lines, then read NAME;PARAMS:value.
    const lines = text.replace(/\r\n|\r/g, '\n').replace(/\n[ \t]/g, '').split('\n');
    let name = '';
    let structured = '';
    for (const line of lines) {
      const m = line.match(/^([A-Za-z-]+)(?:;[^:]*)?:(.*)$/);
      if (!m) continue;
      const key = m[1].toUpperCase();
      const value = m[2];
      if (key === 'FN') name = vUnescape(value);
      else if (key === 'N') structured = value;
      else if (key === 'ORG') fields.push({ key: 'org', value: vUnescape(value.replace(/(?<!\\);/g, ', ')) });
      else if (key === 'TITLE') fields.push({ key: 'title', value: vUnescape(value) });
      else if (key === 'TEL') fields.push({ key: 'phone', value: vUnescape(value) });
      else if (key === 'EMAIL') fields.push({ key: 'email', value: vUnescape(value) });
      else if (key === 'URL') fields.push({ key: 'url', value: vUnescape(value) });
      else if (key === 'ADR') fields.push({ key: 'address', value: vUnescape(value.split(/(?<!\\);/).filter(Boolean).join(', ')) });
      else if (key === 'NOTE') fields.push({ key: 'note', value: vUnescape(value) });
    }
    if (!name && structured) {
      const [last = '', first = ''] = structured.split(/(?<!\\);/).map(vUnescape);
      name = [first, last].filter(Boolean).join(' ');
    }
    if (name) fields.unshift({ key: 'name', value: name });
    return fields;
  }
  if (/^MECARD:/i.test(text)) {
    const p = pairs(text.slice(7));
    const n = p.get('N');
    if (n) fields.push({ key: 'name', value: n.split(',').reverse().join(' ').trim() });
    const map: [string, Extract<Scanned, { kind: 'contact' }>['fields'][number]['key']][] = [
      ['ORG', 'org'],
      ['TEL', 'phone'],
      ['EMAIL', 'email'],
      ['URL', 'url'],
      ['ADR', 'address'],
      ['NOTE', 'note'],
    ];
    for (const [k, key] of map) if (p.get(k)) fields.push({ key, value: p.get(k)! });
    return fields;
  }
  return null;
}

/** What a scanned code holds. */
export function parseScanned(text: string): Scanned {
  const t = text.trim();
  const net = parseWifi(t);
  if (net) return { kind: 'wifi', ...net };
  const contact = parseContact(t);
  if (contact) return { kind: 'contact', fields: contact };
  if (/^https?:\/\/\S+$/i.test(t)) return { kind: 'link', url: t };
  return { kind: 'text', text };
}

/** What jsQR found, as text: its UTF-8 reading, or the bytes as UTF-8 (or Latin-1) when it had none. */
export function scannedText(code: { data: string; binaryData: number[] }): string {
  if (code.data) return code.data;
  const bytes = new Uint8Array(code.binaryData);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}
