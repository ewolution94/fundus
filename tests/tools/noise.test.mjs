// F-606 Noise: the generators' spectra (white flat, pink −3 dB an octave, brown −6), measured on
// rendered buffers with the tool's own Welch spectrum (itself checked on sines first); the loop's
// seam; every sound at the same loudness under its peak ceiling; the rain's drops; the volume curve,
// the sleep timer's plan and the countdown.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BROWN_CORNER,
  FADE_OUT,
  KINDS,
  LOUDNESS,
  LOOP_SECONDS,
  PEAK,
  RAIN,
  Rain,
  SEAM,
  countdown,
  bandDb,
  hertz,
  span,
  fft,
  makeLoop,
  render,
  seamless,
  sleepPlan,
  slope,
  spectrum,
  thirds,
  uniform,
  volumeGain,
} from '../../src/tools/noise/noise.ts';
import { loudnessOf } from '../../src/tools/loudness/loudness.ts';

const near = (value, expected, tolerance, what) => assert.ok(Math.abs(value - expected) <= tolerance, `${what}: ${value}, expected ${expected} ± ${tolerance}`);
const RATE = 48000;

test('the FFT and the spectrum: a sine lands in its bin, its power where Parseval says', () => {
  const n = 16;
  const re = Float64Array.from({ length: n }, (_, i) => Math.cos((2 * Math.PI * 3 * i) / n));
  const im = new Float64Array(n);
  fft(re, im);
  near(re[3], n / 2, 1e-9, 'bin 3');
  near(re[n - 3], n / 2, 1e-9, 'its mirror');
  for (let k = 0; k < n; k++) if (k !== 3 && k !== n - 3) near(Math.hypot(re[k], im[k]), 0, 1e-9, `bin ${k}`);
  // A 1 kHz sine: the band around 1 kHz holds it, an octave away there's next to nothing.
  const x = Float32Array.from({ length: RATE }, (_, i) => Math.sin((2 * Math.PI * 1000 * i) / RATE));
  const s = spectrum(x, RATE);
  assert.ok(bandDb(s, 891, 1122) - bandDb(s, 1782, 2245) > 60, 'a clean peak');
});

test('the generators are seeded: the same seed, the same noise; the uniform numbers fill −1…1', () => {
  for (const kind of KINDS) assert.deepEqual(render(kind, RATE, 0.05, 9)[0], render(kind, RATE, 0.05, 9)[0], kind);
  assert.notDeepEqual(render('pink', RATE, 0.05, 9)[0], render('pink', RATE, 0.05, 10)[0]);
  const u = uniform(5);
  let lo = 1;
  let hi = -1;
  let sum = 0;
  for (let i = 0; i < 100000; i++) {
    const v = u();
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
    sum += v;
  }
  assert.ok(lo >= -1 && hi < 1 && lo < -0.999 && hi > 0.999, `${lo} … ${hi}`);
  near(sum / 100000, 0, 0.01, 'mean');
});

test('the spectra: white flat, pink −3 dB an octave, brown −6, each within a quarter dB', () => {
  for (const [kind, expected] of [
    ['white', 0],
    ['pink', -3],
    ['brown', -6],
  ]) {
    for (const rate of [44100, 48000]) {
      const [left, right] = render(kind, rate, 20, 3);
      near(slope(spectrum(left, rate)), expected, 0.25, `${kind} at ${rate} Hz, left`);
      near(slope(spectrum(right, rate)), expected, 0.25, `${kind} at ${rate} Hz, right`);
    }
  }
  // Pink is flat over the whole range a speaker plays, 50 Hz to 16 kHz, not just in the middle.
  const pink = spectrum(render('pink', RATE, 20, 4)[0], RATE);
  near(slope(pink, 50, 16000), -3, 0.3, 'pink, 50 Hz to 16 kHz');
  // Brown flattens toward its corner, so it can't drift away.
  const brown = spectrum(render('brown', RATE, 20, 4)[0], RATE);
  assert.ok(slope(brown, BROWN_CORNER, BROWN_CORNER * 2.5) > slope(brown, 200, 8000) + 1, 'flatter near the corner');
});

test('stereo: the two sides are different noise (wide, not in the middle)', () => {
  for (const kind of KINDS) {
    const [l, r] = render(kind, RATE, 4, 2);
    let lr = 0;
    let ll = 0;
    let rr = 0;
    for (let i = 0; i < l.length; i++) {
      lr += l[i] * r[i];
      ll += l[i] * l[i];
      rr += r[i] * r[i];
    }
    const corr = lr / Math.sqrt(ll * rr);
    assert.ok(Math.abs(corr) < (kind === 'rain' ? 0.35 : 0.1), `${kind}: correlation ${corr}`);
  }
});

test('rain: drops at about the rate asked, ringing between their pitches, over a bed without lows', () => {
  const [l, r] = render('rain', RATE, 30, 11);
  const s = spectrum(l, RATE);
  const bands = thirds(s);
  const at = (hz) => bands[Math.round(Math.log2(hz / 1000) * 3) + 15];
  // Most of it between the drops' pitches; the bed's lows are taken off.
  assert.ok(at(2000) - at(63) > 3, `2 kHz ${at(2000)} over 63 Hz ${at(63)}`);
  assert.ok(at(2000) - at(16000) > 10, 'and it falls off at the top');
  // Count the drops: bursts in 5 ms blocks well above the bed.
  const block = RATE / 200;
  const energy = [];
  for (let i = 0; i + block <= l.length; i += block) {
    let e = 0;
    for (let j = i; j < i + block; j++) e += l[j] * l[j] + r[j] * r[j];
    energy.push(e / block);
  }
  const median = [...energy].sort((a, b) => a - b)[energy.length >> 1];
  let onsets = 0;
  for (let i = 1; i < energy.length; i++) if (energy[i] > median * 4 && energy[i - 1] <= median * 4) onsets++;
  // Most of it, as the caption says, from a few hundred hertz to a few kilohertz.
  const [lo, hi] = span(bands);
  assert.ok(lo >= 100 && lo <= 500 && hi >= 3000 && hi <= 8000, `${lo} to ${hi} Hz`);
  assert.equal(hertz(198.4), '200 Hz');
  assert.equal(hertz(1587), '1.6 kHz');
  assert.equal(hertz(1587, ','), '1,6 kHz');
  assert.equal(hertz(5040), '5 kHz');
  const perSecond = onsets / 30;
  assert.ok(perSecond > 3 && perSecond < RAIN.drops, `${perSecond.toFixed(1)} drops a second heard over the bed`);
  // All of them, soft ones too: a Poisson process at the rate asked.
  const rain = new Rain(11, RATE);
  rain.fill(new Float32Array(RATE * 30), new Float32Array(RATE * 30));
  near(rain.started / 30, RAIN.drops, RAIN.drops * 0.08, 'drops a second');
});

test('the loop: its seam is an equal-power crossfade; where it comes round, the sound goes on as generated', () => {
  // The head fades in as the samples after the end fade out, their weights' squares summing to one.
  const head = seamless(Float32Array.from({ length: 1100 }, (_, i) => (i < 1000 ? 1 : 0)), 1000, 100);
  const tail = seamless(Float32Array.from({ length: 1100 }, (_, i) => (i < 1000 ? 0 : 1)), 1000, 100);
  assert.equal(head.length, 1000);
  for (let i = 0; i < 100; i++) near(head[i] ** 2 + tail[i] ** 2, 1, 1e-6, `power at ${i}`);
  assert.ok(head[0] < 0.01 && tail[0] > 0.9999, 'it starts as the sound after the end');
  assert.ok(head[99] > 0.9999 && tail[99] < 0.01, 'and ends as its own head');
  for (let i = 100; i < 1000; i++) assert.equal(head[i], 1);
  assert.throws(() => seamless(new Float32Array(1100), 1050, 100), RangeError);
  // Equal power: two unrelated noises crossfaded keep their level all through the fade.
  const [a] = render('white', RATE, 3, 1);
  const n = RATE;
  const z = seamless(a, n, n);
  const rms = (from, to) => Math.sqrt(z.slice(from, to).reduce((s, v) => s + v * v, 0) / (to - from));
  const whole = Math.sqrt(a.slice(0, n).reduce((s, v) => s + v * v, 0) / n);
  for (const at of [0.1, 0.5, 0.9]) near(20 * Math.log10(rms(at * n - 2000, at * n + 2000) / whole), 0, 0.4, `level at ${at} of the fade`);
  // A real loop: the jump where it comes round is no bigger than the steps inside it.
  for (const kind of KINDS) {
    const loop = makeLoop(kind, RATE, 4, 2);
    for (const c of loop.channels) {
      const jump = Math.abs(c[0] - c[c.length - 1]);
      let steps = 0;
      for (let i = 1; i < c.length; i++) steps += Math.abs(c[i] - c[i - 1]);
      const mean = steps / (c.length - 1);
      assert.ok(jump < mean * 6, `${kind}: seam ${jump.toFixed(4)} against steps of ${mean.toFixed(4)}`);
    }
  }
});

test('every sound at the same loudness, its peaks under the ceiling; the loops as long as said', () => {
  for (const kind of KINDS) {
    const loop = makeLoop(kind, RATE);
    assert.equal(loop.channels[0].length, LOOP_SECONDS[kind] * RATE, `${kind} length`);
    let peak = 0;
    for (const c of loop.channels) for (let i = 0; i < c.length; i++) peak = Math.max(peak, Math.abs(c[i]));
    assert.ok(peak <= PEAK + 1e-6, `${kind} peak ${peak}`);
    const measured = loudnessOf(loop.channels, RATE).integrated;
    near(measured, loop.lufs, 0.05, `${kind} measured again`);
    // Levelled to the target unless the ceiling stopped it first.
    if (peak < PEAK - 1e-3) near(loop.lufs, LOUDNESS, 0.1, `${kind} loudness`);
    else assert.ok(loop.lufs < LOUDNESS, `${kind} held by its peaks`);
  }
  assert.ok(SEAM >= 1);
});

test('the volume curve, the sleep timer, the countdown', () => {
  assert.equal(volumeGain(0), 0);
  assert.equal(volumeGain(100), 1);
  near(volumeGain(50), 0.25, 1e-12, 'squared');
  assert.equal(volumeGain(140), 1);
  assert.equal(volumeGain(-5), 0);
  assert.equal(sleepPlan(10, 0), null);
  assert.deepEqual(sleepPlan(10, 15), { fadeFrom: 10 + 900 - FADE_OUT, end: 910 });
  assert.deepEqual(sleepPlan(0, 90), { fadeFrom: 5400 - 30, end: 5400 });
  assert.equal(countdown(900), '15:00');
  assert.equal(countdown(899.2), '15:00');
  assert.equal(countdown(61), '1:01');
  assert.equal(countdown(5400), '1:30:00');
  assert.equal(countdown(-3), '0:00');
});
