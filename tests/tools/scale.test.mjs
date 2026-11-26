import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseColour, contrast, ratioText, oklchOf, toHex } from '../../src/tools/colours/colours.ts';
import {
  STEPS,
  LIGHTNESS,
  scale,
  gamutMap,
  oklchToRgb,
  rgbToOklch,
  deltaEOK,
  apca,
  envelope,
  nearestStep,
  lightnesses,
  passesAA,
  tokenName,
  oklchText,
  p3Text,
  toCss,
  toTailwind4,
  toTailwind3,
  toTokens,
} from '../../src/tools/scale/scale.ts';

const c = (s) => parseColour(s);
const near = (a, b, eps, what) => assert.ok(Math.abs(a - b) <= eps, `${what ?? ''} ${a} ≉ ${b}`);

test('OKLCH ↔ sRGB against known values (CSS Color 4, Ottosson)', () => {
  const [L, C, H] = oklchOf(c('#ff0000'));
  near(L, 0.62796, 0.0001, 'red L');
  near(C, 0.25768, 0.0001, 'red C');
  near(H, 29.2339, 0.01, 'red H');
  const white = oklchOf(c('#ffffff'));
  near(white[0], 1, 0.0001, 'white L');
  near(white[1], 0, 0.0001, 'white C');
  const blue = oklchOf(c('#0000ff'));
  near(blue[0], 0.45201, 0.0001, 'blue L');
  near(blue[1], 0.31321, 0.0001, 'blue C');
  near(blue[2], 264.052, 0.01, 'blue H');
  // And back: oklch(62.8% 0.2577 29.23) is red.
  const rgb = oklchToRgb([0.62796, 0.25768, 29.2339], 'srgb');
  rgb.forEach((v, i) => near(v, [1, 0, 0][i], 0.001, 'back to red'));
  assert.deepEqual(rgbToOklch([1, 1, 1], 'srgb').slice(0, 2).map((v) => Math.round(v * 1000) / 1000), [1, 0]);
});

test('Display P3: sRGB red is color(display-p3 0.9175 0.2003 0.1386)', () => {
  const p3 = gamutMap(oklchOf(c('#ff0000')), 'p3');
  assert.equal(p3.mapped, false, 'sRGB sits inside P3');
  assert.equal(p3Text(p3.rgb), 'color(display-p3 0.9175 0.2003 0.1386)');
  // P3's own red is outside sRGB; brought back it keeps its hue.
  const p3red = rgbToOklch([1, 0, 0], 'p3');
  const back = gamutMap(p3red, 'srgb');
  assert.equal(back.mapped, true);
  const [, , H] = rgbToOklch(back.rgb, 'srgb');
  near(H, p3red[2], 2.5, 'hue kept');
});

test('gamut mapping: lightness and hue kept, chroma lowered until it fits', () => {
  for (const lch of [
    [0.7, 0.4, 150],
    [0.5, 0.35, 264],
    [0.9, 0.3, 100],
    [0.3, 0.3, 30],
  ]) {
    const { rgb, mapped } = gamutMap(lch, 'srgb');
    assert.equal(mapped, true, `${lch} is outside sRGB`);
    rgb.forEach((v) => assert.ok(v >= 0 && v <= 1, `inside: ${rgb}`));
    const got = rgbToOklch(rgb, 'srgb');
    near(got[0], lch[0], 0.02, `L of ${lch}`);
    assert.ok(got[1] < lch[2] && got[1] < lch[1], 'less chroma');
    near(got[2], lch[2], 4, `H of ${lch}`);
    // Within a just-noticeable difference of the most chroma that fits at that L and H.
    assert.ok(deltaEOK(got, [lch[0], got[1], lch[2]]) < 0.02);
  }
  // Inside stays as it is; past white and black are white and black.
  const inside = gamutMap(oklchOf(c('#3b82f6')), 'srgb');
  assert.equal(inside.mapped, false);
  assert.equal(toHex({ r: inside.rgb[0], g: inside.rgb[1], b: inside.rgb[2], alpha: 1 }), '#3b82f6');
  assert.deepEqual(gamutMap([1.2, 0.1, 40], 'srgb').rgb, [1, 1, 1]);
  assert.deepEqual(gamutMap([0, 0.1, 40], 'srgb').rgb, [0, 0, 0]);
});

test('WCAG 2: #777777 on white is 4.48, and fails AA', () => {
  const r = contrast(c('#777777'), c('#ffffff'));
  assert.equal(ratioText(r), '4.48');
  assert.equal(passesAA(r), false);
  assert.equal(passesAA(contrast(c('#767676'), c('#ffffff'))), true, '#767676 is the lightest grey that passes');
});

test('APCA Lc: the reference values of 0.0.98G-4g', () => {
  near(apca(c('#888888'), c('#ffffff')), 63.056, 0.01, '#888 on white');
  near(apca(c('#ffffff'), c('#888888')), -68.541, 0.01, 'white on #888');
  near(apca(c('#000000'), c('#ffffff')), 106.04, 0.01, 'black on white');
  near(apca(c('#ffffff'), c('#000000')), -107.885, 0.01, 'white on black');
  assert.equal(apca(c('#777777'), c('#787878')), 0, 'too close to tell');
});

test('the steps: Tailwind’s lightness, stretched around the colour’s own step', () => {
  assert.equal(STEPS.length, 11);
  assert.equal(nearestStep(0.63), 500);
  assert.equal(nearestStep(0.99), 50);
  assert.equal(nearestStep(0.1), 950);
  const Ls = lightnesses(0.7, 5);
  assert.equal(Ls[5], 0.7);
  for (let i = 1; i < Ls.length; i++) assert.ok(Ls[i] < Ls[i - 1], 'lightness falls step by step');
  // Unstretched when the colour sits where the step is anyway.
  lightnesses(LIGHTNESS[5], 5).forEach((L, i) => near(L, LIGHTNESS[i], 1e-9));
  // The envelope: most chroma in the middle, none at white.
  assert.equal(envelope(0.6), 1);
  assert.equal(envelope(1), 0);
  assert.ok(envelope(0.3) < envelope(0.5) && envelope(0.97) < envelope(0.8));
});

test('a scale: the colour on its step byte for byte, steps falling in lightness, all inside sRGB', () => {
  const blue = c('#3b82f6');
  const near500 = scale(blue, { anchor: 'nearest', hueShift: false });
  assert.deepEqual(near500.map((s) => s.step), [...STEPS]);
  const own = near500.find((s) => s.own);
  assert.equal(own.step, 500);
  assert.equal(own.hex, '#3b82f6');
  for (let i = 1; i < near500.length; i++) assert.ok(near500[i].oklch[0] < near500[i - 1].oklch[0], `step ${near500[i].step} darker`);
  for (const s of near500) {
    assert.match(s.hex, /^#[0-9a-f]{6}$/);
    if (!s.own) near(s.oklch[2], own.oklch[2], 1.5, `hue of ${s.step}`);
  }
  // 50 is nearly white, 950 nearly black; the ends hold less chroma than the middle.
  assert.ok(near500[0].oklch[0] > 0.95 && near500[10].oklch[0] < 0.3);
  assert.ok(near500[0].oklch[1] < own.oklch[1] / 4 && near500[10].oklch[1] < own.oklch[1]);
  // Pinned to 200, the same colour is 200 and the darker steps stretch down toward black.
  const pinned = scale(blue, { anchor: 200, hueShift: false });
  assert.equal(pinned.find((s) => s.own).step, 200);
  assert.equal(pinned[2].hex, '#3b82f6');
  assert.ok(pinned[10].oklch[0] < near500[10].oklch[0]);
  // A yellow lands near the top.
  assert.equal(scale(c('#ffe14a'), { anchor: 'nearest', hueShift: false }).find((s) => s.own).step, 100);
  // A grey stays grey.
  for (const s of scale(c('#808080'), { anchor: 'nearest', hueShift: true })) assert.ok(s.oklch[1] < 0.002, `${s.step} grey`);
});

test('contrast per step, and AA marked where text passes', () => {
  const s = scale(c('#3b82f6'), { anchor: 'nearest', hueShift: false });
  const own = s[5];
  near(own.onWhite.ratio, contrast(c('#3b82f6'), c('#fff')), 1e-9);
  assert.equal(passesAA(own.onWhite.ratio), false, '#3b82f6 on white is 3.68');
  assert.ok(s[6].onWhite.ratio >= 4.5 && passesAA(s[6].onWhite.ratio), '600 passes on white');
  assert.ok(passesAA(s[0].onBlack.ratio) && !passesAA(s[10].onBlack.ratio));
  assert.ok(s[10].onWhite.lc > 90 && s[0].onBlack.lc < -90, 'dark on white is positive, light on black negative');
  assert.equal(s[0].onWhite.lc, 0, '50 on white: too little to read');
});

test('the hue shift turns lights toward yellow and darks toward red or violet, a few degrees', () => {
  const plain = scale(c('#3b82f6'), { anchor: 'nearest', hueShift: false });
  const turned = scale(c('#3b82f6'), { anchor: 'nearest', hueShift: true });
  assert.equal(turned[5].hex, plain[5].hex, 'the colour itself stays');
  assert.ok(turned[0].oklch[2] < plain[0].oklch[2] - 2, 'blue’s lights turn down toward yellow');
  assert.ok(turned[10].oklch[2] > plain[10].oklch[2] + 2, 'blue’s darks turn toward violet');
  const yellow = scale(c('#eab308'), { anchor: 'nearest', hueShift: true });
  const flat = scale(c('#eab308'), { anchor: 'nearest', hueShift: false });
  assert.ok(yellow[10].oklch[2] < flat[10].oklch[2] - 2, 'yellow’s darks turn toward red');
  for (let i = 0; i < 11; i++) assert.ok(Math.abs(turned[i].oklch[2] - plain[i].oklch[2]) < 10);
});

test('names for variables', () => {
  assert.equal(tokenName(''), 'brand');
  assert.equal(tokenName('Brand Blue'), 'brand-blue');
  assert.equal(tokenName('Grün'), 'grun');
  assert.equal(tokenName('  Straße 2 '), 'strasse-2');
  assert.equal(tokenName('500'), 'c-500');
});

test('out: CSS with hex first, oklch() under @supports, wider colours for P3 screens', () => {
  const s = scale(c('#3b82f6'), { anchor: 'nearest', hueShift: false });
  const css = toCss(s, 'brand');
  assert.match(css, /^:root \{\n {2}--brand-50: #[0-9a-f]{6};\n/);
  assert.ok(css.includes('  --brand-500: #3b82f6;'));
  assert.ok(css.includes('@supports (color: oklch(0% 0 0)) {'));
  assert.ok(css.includes(`    --brand-500: ${oklchText(s[5].oklch)};`));
  assert.equal(css.match(/--brand-950:/g).length >= 2, true);
  // A vivid green is wider in P3, so it gets a P3 rule.
  const green = toCss(scale(c('oklch(0.7 0.3 150)'), { anchor: 'nearest', hueShift: false }), 'go');
  assert.ok(green.includes('@media (color-gamut: p3)'));
  assert.equal(oklchText([0.6234, 0.18834, 259.81]), 'oklch(62.3% 0.188 259.8)');
  assert.equal(oklchText([1, 0, 0]), 'oklch(100% 0 0)');
});

test('out: Tailwind v4, v3 and design tokens', () => {
  const s = scale(c('#3b82f6'), { anchor: 'nearest', hueShift: false });
  const v4 = toTailwind4(s, 'brand');
  assert.match(v4, /^@theme \{\n {2}--color-brand-50: oklch\(/);
  assert.equal(v4.match(/--color-brand-\d+:/g).length, 11);
  const v3 = toTailwind3(s, 'brand');
  assert.ok(v3.includes("          500: '#3b82f6',"));
  assert.ok(toTailwind3(s, 'brand-blue').includes("'brand-blue': {"));
  const tokens = JSON.parse(toTokens(s, 'brand'));
  assert.deepEqual(Object.keys(tokens.brand), STEPS.map(String));
  assert.equal(tokens.brand['500'].$type, 'color');
  assert.equal(tokens.brand['500'].$value.hex, '#3b82f6');
  assert.equal(tokens.brand['500'].$value.colorSpace, 'oklch');
  assert.equal(tokens.brand['500'].$value.components.length, 3);
});
