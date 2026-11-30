// F-304 Loudness: EBU Tech 3341's loudness cases and Tech 3342's range cases on signals made here,
// the K-weighting at 48 kHz and at other rates, the true peak against sines whose crest falls
// between samples, the gain that stops at the ceiling, and the WAV it writes.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  kWeighting,
  weights,
  loudnessOf,
  Meter,
  PeakMeter,
  plan,
  readTarget,
  factor,
  wav,
  wavHeader,
  pcmBytes,
  noise,
  overLimit,
  level,
  signed,
  suffixFor,
  clock,
  tickStep,
  db,
  CEILING,
  PHASES,
} from '../../src/tools/loudness/loudness.ts';

const RATE = 48000;
const near = (value, expected, tolerance, what) => assert.ok(Math.abs(value - expected) <= tolerance, `${what}: ${value}, expected ${expected} ± ${tolerance}`);

/** A sine at `dbfs` peak, `seconds` long, as one channel; `phase` in degrees. */
function sine(dbfs, seconds, hz = 1000, rate = RATE, phase = 0) {
  const a = 10 ** (dbfs / 20);
  const n = Math.round(seconds * rate);
  const out = new Float32Array(n);
  const w = (2 * Math.PI * hz) / rate;
  const p = (phase * Math.PI) / 180;
  for (let i = 0; i < n; i++) out[i] = a * Math.sin(w * i + p);
  return out;
}

/** Parts one after another: [[dbfs, seconds], …] of a 1 kHz sine. */
function steps(parts, rate = RATE) {
  const pieces = parts.map(([d, s]) => sine(d, s, 1000, rate));
  const out = new Float32Array(pieces.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of pieces) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

const stereo = (x) => [x, x.slice()];

test('K-weighting: the standard’s 48 kHz coefficients, and the same filter at other rates', () => {
  const [shelf, hp] = kWeighting(48000);
  near(shelf.b0, 1.53512485958697, 1e-12, 'b0');
  near(hp.a1, -1.99004745483398, 1e-12, 'a1');
  // The bilinear transform at 48.0001 kHz lands on the printed coefficients.
  const [s2, h2] = kWeighting(48000.0001);
  for (const k of ['b0', 'b1', 'b2', 'a1', 'a2']) {
    near(s2[k], shelf[k], 1e-6, `shelf ${k}`);
    near(h2[k], hp[k], 1e-6, `high pass ${k}`);
  }
  // At 44.1 kHz a 1 kHz sine at −23 dBFS still measures −23 LUFS.
  const l = loudnessOf(stereo(sine(-23, 20, 1000, 44100)), 44100);
  near(l.integrated, -23, 0.1, '44.1 kHz');
  const l96 = loudnessOf(stereo(sine(-23, 10, 1000, 96000)), 96000);
  near(l96.integrated, -23, 0.1, '96 kHz');
});

test('channel weights: stereo, 5.0, 5.1 without its LFE', () => {
  assert.deepEqual(weights(1), [1]);
  assert.deepEqual(weights(2), [1, 1]);
  assert.deepEqual(weights(5), [1, 1, 1, 1.41, 1.41]);
  assert.deepEqual(weights(6), [1, 1, 1, 0, 1.41, 1.41]);
});

test('EBU Tech 3341 cases 1 and 2: a stereo 1 kHz sine at −23 and −33 dBFS', () => {
  const a = loudnessOf(stereo(sine(-23, 20)));
  near(a.integrated, -23, 0.1, 'case 1 integrated');
  near(a.momentaryMax, -23, 0.1, 'momentary');
  near(a.shortTermMax, -23, 0.1, 'short-term');
  near(a.range, 0, 0.1, 'a steady tone has no range');
  near(a.samplePeak, -23, 0.01, 'sample peak');
  near(a.truePeak, -23, 0.2, 'true peak');
  near(a.seconds, 20, 1e-9, 'seconds');
  const b = loudnessOf(stereo(sine(-33, 20)));
  near(b.integrated, -33, 0.1, 'case 2');
});

test('EBU Tech 3341 cases 3 to 5: the gates keep the quiet parts out', () => {
  near(loudnessOf(stereo(steps([[-36, 10], [-23, 60], [-36, 10]]))).integrated, -23, 0.1, 'case 3 (relative gate)');
  near(loudnessOf(stereo(steps([[-72, 10], [-36, 10], [-23, 60], [-36, 10], [-72, 10]]))).integrated, -23, 0.1, 'case 4 (both gates)');
  near(loudnessOf(stereo(steps([[-26, 20], [-20, 20.1], [-26, 20]]))).integrated, -23, 0.1, 'case 5');
});

test('EBU Tech 3341 case 6: 5.0 channels, the surrounds weighted 1.41', () => {
  const l = sine(-28, 20);
  const c = sine(-24, 20);
  const s = sine(-30, 20);
  near(loudnessOf([l, l.slice(), c, s, s.slice()]).integrated, -23, 0.1, 'case 6');
  // The same with an LFE in the fourth place: it doesn't count.
  const lfe = sine(-6, 20, 60);
  near(loudnessOf([l, l.slice(), c, lfe, s, s.slice()]).integrated, -23, 0.1, '5.1');
});

test('EBU Tech 3341 case 9: short-term stays at −23 while the tone switches every 1.34 / 1.66 s', () => {
  const parts = [];
  for (let i = 0; i < 5; i++) parts.push([-20, 1.34], [-30, 1.66]);
  const x = steps(parts);
  const l = loudnessOf(stereo(x));
  // Every whole 3 s window holds one of each.
  const curve = [...l.shortTerm].slice(30);
  for (const v of curve.slice(0, curve.length - 1)) near(v, -23, 0.1, 'short-term');
  near(l.shortTermMax, -23, 0.1, 'short-term max');
});

test('EBU Tech 3342 cases 1 to 4: the loudness range', () => {
  near(loudnessOf(stereo(steps([[-20, 20], [-30, 20]]))).range, 10, 1, 'case 1');
  near(loudnessOf(stereo(steps([[-20, 20], [-15, 20]]))).range, 5, 1, 'case 2');
  near(loudnessOf(stereo(steps([[-40, 20], [-20, 20]]))).range, 20, 1, 'case 3');
  near(loudnessOf(stereo(steps([[-50, 20], [-35, 20], [-20, 20], [-35, 20], [-50, 20]]))).range, 15, 1, 'case 4');
});

test('mono counts once (BS.1770): a mono sine at −23 dBFS is −26 LUFS', () => {
  near(loudnessOf([sine(-23, 10)]).integrated, -26.01, 0.1, 'mono');
});

test('silence and very short sounds: nothing to gate, no loudness', () => {
  const quiet = loudnessOf(stereo(new Float32Array(RATE * 5)));
  assert.equal(quiet.integrated, -Infinity);
  assert.equal(quiet.samplePeak, -Infinity);
  assert.equal(quiet.range, 0);
  const short = loudnessOf(stereo(sine(-20, 0.3)));
  assert.equal(short.integrated, -Infinity, 'under 400 ms: no whole block');
  assert.equal(short.shortTermMax, -Infinity);
  assert.equal(plan(quiet, -14), null, 'no plan without a loudness');
});

test('fed in slices, the meter reads the same as all at once', () => {
  const x = stereo(steps([[-30, 4], [-18, 7.3], [-25, 3]]));
  const whole = loudnessOf(x);
  const m = new Meter(2);
  const p = new PeakMeter(2);
  for (let at = 0; at < x[0].length; at += 12345) {
    const to = Math.min(x[0].length, at + 12345);
    m.add(x, at, to);
  }
  p.max = m.peak;
  for (let at = 0; at < x[0].length; at += 7777) p.add(x, at, Math.min(x[0].length, at + 7777));
  const sliced = m.result(p.max);
  near(sliced.integrated, whole.integrated, 1e-9, 'integrated');
  near(sliced.range, whole.range, 1e-9, 'range');
  near(sliced.truePeak, whole.truePeak, 1e-9, 'true peak');
  assert.equal(sliced.shortTerm.length, whole.shortTerm.length);
});

/** EBU Tech 3341's tolerance for a true peak: +0.2 / −0.4 dB. */
const tp = (value, expected, what) => assert.ok(value - expected <= 0.2 && value - expected >= -0.4, `${what}: ${value} dBTP, expected ${expected} +0.2/−0.4`);

/** A sine of amplitude `a` (full scale 1) at `hz`, `phase` degrees, tapered 10 ms at both ends. */
function tone(a, seconds, hz, phase = 0, rate = RATE) {
  const x = sine(db(a), seconds, hz, rate, phase);
  const taper = Math.round(0.01 * rate);
  for (let i = 0; i < taper; i++) {
    const g = i / taper;
    x[i] *= g;
    x[x.length - 1 - i] *= g;
  }
  return x;
}

test('true peak: EBU Tech 3341 cases 15 to 19, sines whose crests fall between samples', () => {
  tp(loudnessOf(stereo(tone(0.5, 1, RATE / 4, 0))).truePeak, -6, 'case 15 (fs/4, 0°)');
  tp(loudnessOf(stereo(tone(0.5, 1, RATE / 4, 45))).truePeak, -6, 'case 16 (fs/4, 45°)');
  tp(loudnessOf(stereo(tone(0.5, 1, RATE / 6, 60))).truePeak, -6, 'case 17 (fs/6, 60°)');
  tp(loudnessOf(stereo(tone(0.5, 1, RATE / 8, 67.5))).truePeak, -6, 'case 18 (fs/8, 67.5°)');
  const loud = loudnessOf(stereo(tone(1.41, 1, RATE / 4, 45)));
  tp(loud.truePeak, 3, 'case 19 (fs/4 at 1.41, 45°)');
  near(loud.samplePeak, 0, 0.03, 'whose samples stop at full scale');
  near(loudnessOf(stereo(tone(0.5, 1, RATE / 4, 45))).samplePeak, -9.03, 0.02, 'the samples 3 dB under the crest');
});

test('true peak: EBU Tech 3341 cases 20 to 23, one loud period made at 4× and brought down at each offset', () => {
  // At 192 kHz: fs/6 at 0.5 with one period of fs/4 at 1.0 between two zero crossings, then a
  // windowed-sinc low pass at 20 kHz and every fourth sample from offset 0, 1, 2 or 3.
  const up = 4 * RATE;
  const n = up / 10;
  const x = new Float64Array(n);
  const p6 = up / (RATE / 6);
  const p4 = up / (RATE / 4);
  const at = Math.round(n / 2 / p6) * p6;
  for (let i = 0; i < n; i++) {
    if (i >= at && i < at + p4) x[i] = Math.sin((2 * Math.PI * (i - at)) / p4);
    else x[i] = 0.5 * Math.sin((2 * Math.PI * (i < at ? i : i - p4)) / p6);
  }
  const taps = 511;
  const fc = 20000 / up;
  const h = new Float64Array(taps);
  let sum = 0;
  for (let k = 0; k < taps; k++) {
    const m = k - (taps - 1) / 2;
    const sinc = m === 0 ? 2 * fc : Math.sin(2 * Math.PI * fc * m) / (Math.PI * m);
    const blackman = 0.42 - 0.5 * Math.cos((2 * Math.PI * k) / (taps - 1)) + 0.08 * Math.cos((4 * Math.PI * k) / (taps - 1));
    h[k] = sinc * blackman;
    sum += h[k];
  }
  const lp = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let y = 0;
    for (let k = 0; k < taps; k++) {
      const j = i + (taps - 1) / 2 - k;
      if (j >= 0 && j < n) y += (h[k] / sum) * x[j];
    }
    lp[i] = y;
  }
  for (const offset of [0, 1, 2, 3]) {
    const down = new Float32Array(Math.floor((n - offset) / 4));
    for (let i = 0; i < down.length; i++) down[i] = lp[offset + 4 * i];
    tp(loudnessOf(stereo(down)).truePeak, 0, `case ${20 + offset} (offset ${offset})`);
  }
});

test('true peak: a 997 Hz sine at full scale reads 0 dBTP', () => {
  tp(loudnessOf([sine(0, 1, 997)]).truePeak, 0, '997 Hz');
});

test('true peak: skipping quiet stretches finds the same peak as reading everything', () => {
  // Quiet noise with one loud burst near the end, read in slices.
  const random = noise(7);
  const x = new Float32Array(RATE * 3);
  for (let i = 0; i < x.length; i++) x[i] = (random() - 0.5) * 0.02;
  x.set(sine(-3, 0.05, 9000, RATE, 20), x.length - 3000);
  const fast = new PeakMeter(1, 0);
  for (let at = 0; at < x.length; at += 5000) fast.add([x], at, Math.min(x.length, at + 5000));
  // Every output of every phase, by hand.
  let full = 0;
  for (let n = 0; n < x.length; n++)
    for (const h of PHASES) {
      let y = 0;
      for (let k = 0; k < 12; k++) y += h[k] * (n - k >= 0 ? x[n - k] : 0);
      full = Math.max(full, Math.abs(y));
    }
  near(fast.max, full, 1e-6, 'the same peak');
  near(db(fast.max), -3, 0.3, 'the burst');
});

test('the gain: to the target, or as far as the ceiling lets it', () => {
  // A quiet track with room: all the way.
  let p = plan({ integrated: -20, truePeak: -8 }, -14);
  near(p.gain, 6, 1e-9, 'gain');
  near(p.result, -14, 1e-9, 'result');
  assert.equal(p.short, 0);
  near(p.peak, -2, 1e-9, 'peak after');
  // Its peak would pass −1 dBTP: the gain stops there, 2 LU short.
  p = plan({ integrated: -20, truePeak: -5 }, -14);
  near(p.gain, 4, 1e-9, 'stops at the ceiling');
  near(p.peak, CEILING, 1e-9);
  near(p.short, 2, 1e-9, 'short');
  // A loud master turned down to −14.
  p = plan({ integrated: -8.3, truePeak: 0.4 }, -14);
  near(p.gain, -5.7, 1e-9, 'down');
  assert.equal(p.short, 0);
  // Already at the target but over the ceiling: it comes down to the ceiling.
  p = plan({ integrated: -14, truePeak: 0.5 }, -14);
  near(p.gain, -1.5, 1e-9);
  near(p.short, 1.5, 1e-9);
  // −23 for broadcast with plenty of room.
  near(plan({ integrated: -16, truePeak: -1.2 }, -23).gain, -7, 1e-9, 'broadcast');
  near(factor(6), 1.9952623, 1e-6, '6 dB');
  near(factor(-6), 0.5011872, 1e-6);
});

test('a measured file normalised to −14 measures −14 again', () => {
  const x = stereo(steps([[-30, 5], [-22, 10], [-26, 5]]));
  const before = loudnessOf(x);
  const p = plan(before, -14);
  const g = factor(p.gain);
  const after = loudnessOf(x.map((ch) => ch.map((v) => v * g)));
  near(after.integrated, -14, 0.05, 'integrated after');
  assert.ok(after.truePeak <= CEILING + 0.01, `peak after: ${after.truePeak}`);
});

test('a target of your own: under zero, between −40 and −5', () => {
  assert.equal(readTarget(-18), -18);
  assert.equal(readTarget(18), -18, 'typed without its minus');
  assert.equal(readTarget(-18.54), -18.5);
  assert.ok(Number.isNaN(readTarget(-3)));
  assert.ok(Number.isNaN(readTarget(-41)));
  assert.ok(Number.isNaN(readTarget(NaN)));
});

test('16-bit and 24-bit WAVs: the head, the samples, the gain', () => {
  const x = [Float32Array.from([0, 0.5, -0.5, 1, -1, 0.25]), Float32Array.from([0.1, 0.2, 0.3, 0.4, 0.5, 0.6])];
  const w16 = wav(x, 1, 16);
  const v = new DataView(w16.buffer);
  const ascii = (b, at, n) => String.fromCharCode(...b.subarray(at, at + n));
  assert.equal(ascii(w16, 0, 4), 'RIFF');
  assert.equal(ascii(w16, 8, 4), 'WAVE');
  assert.equal(v.getUint16(20, true), 1, 'PCM');
  assert.equal(v.getUint16(22, true), 2);
  assert.equal(v.getUint32(24, true), 48000);
  assert.equal(v.getUint16(34, true), 16);
  assert.equal(ascii(w16, 36, 4), 'data');
  assert.equal(v.getUint32(40, true), 6 * 2 * 2);
  assert.equal(w16.length, 44 + 24);
  assert.equal(v.getUint32(4, true), w16.length - 8);
  // Left channel's second sample: 0.5 → 16383 or 16384 (dither of one step either way).
  const s = v.getInt16(44 + 4, true);
  assert.ok(Math.abs(s - 16383.5) <= 1.5, `${s}`);
  assert.ok(Math.abs(v.getInt16(44 + 12, true) - 32767) <= 1, 'full scale');
  assert.ok(v.getInt16(44 + 16, true) <= -32766, 'minus full scale');

  const w24 = wav(x, factor(-6), 24);
  const u = new DataView(w24.buffer);
  assert.equal(u.getUint16(20, true), 0xfffe, 'extensible for 24 bits');
  assert.equal(u.getUint16(16, true) + 0, 40);
  assert.equal(u.getUint16(34, true), 24);
  assert.equal(u.getUint16(38, true), 24, 'valid bits');
  assert.equal(u.getUint32(40, true), 3, 'front left and right');
  assert.equal(ascii(w24, 60, 4), 'data');
  assert.equal(u.getUint32(64, true), 6 * 2 * 3);
  assert.equal(w24.length, 68 + 36);
  const at = 68 + (1 * 2 + 0) * 3;
  const int24 = (w24[at] | (w24[at + 1] << 8) | (w24[at + 2] << 16)) << 8 >> 8;
  near(int24, Math.round(0.5 * 8388607 * factor(-6)), 1, '0.5 at −6 dB');
  // Mono 24-bit with an odd count gets its pad byte.
  const odd = wav([Float32Array.from([0.1, 0.2, 0.3])], 1, 24);
  assert.equal(odd.length, 68 + 9 + 1);
  assert.equal(new DataView(odd.buffer).getUint32(64, true), 9);
  // 5.1 names its speakers.
  const head = wavHeader(0, 6, 16);
  assert.equal(new DataView(head.buffer).getUint32(40, true), 0x60f);
  // Dither is repeatable for a seed and stays within a step.
  const quiet = [new Float32Array(1000)];
  const bytes = pcmBytes(quiet, 0, 1000, 1, 16, noise(1));
  const ints = new Int16Array(bytes.buffer);
  assert.ok(ints.every((i) => Math.abs(i) <= 1));
  assert.ok(ints.some((i) => i !== 0), 'dithered');
});

test('the length limit: an hour on a computer, a quarter on a phone', () => {
  assert.equal(overLimit(60 * 60, false), null);
  assert.equal(overLimit(61 * 60, false), 61);
  assert.equal(overLimit(15 * 60 + 3, true), 15.1);
  assert.equal(overLimit(NaN, true), null);
});

test('words: levels, gains, names, the time axis', () => {
  assert.equal(level(-14.04, 'point'), '−14.0');
  assert.equal(level(-9.96, 'comma'), '−10,0');
  assert.equal(level(-Infinity, 'point'), '–');
  assert.equal(signed(3.21, 'point'), '+3.2');
  assert.equal(signed(-1, 'comma'), '−1,0');
  assert.equal(signed(0.01, 'point'), '±0.0');
  assert.equal(suffixFor(-14), '14lufs');
  assert.equal(suffixFor(-18.5), '18_5lufs');
  assert.equal(clock(65), '1:05');
  assert.equal(clock(3725), '1:02:05');
  assert.equal(tickStep(200), 60);
  assert.equal(tickStep(20), 5);
  assert.equal(tickStep(3600), 900);
});
