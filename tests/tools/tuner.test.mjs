// F-305 Tuner & metronome: YIN on synthetic sines (E2 within a cent, 440, 1000, with noise, with
// overtones, at 44.1 and 48 kHz), notes and cents against A4 from 415 to 466, English and German
// names, the instruments' strings, the steadier; the metronome's lookahead arithmetic, accents,
// subdivisions, a tempo change mid-bar, catching up after a sleep, and tap tempo.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yin, sounding, shortest, read, label, nameOf, midiOf, hzOf, parseNote, clampA4, needle, rmsDb, Steady, PRESETS, IN_TUNE, GATES } from '../../src/tools/tuner/tuner.ts';
import { Schedule, gap, tap, tapBpm, tempoName, clampBpm, clampBeats, clampSub, TAP_RESET, AHEAD, TIMER_MS } from '../../src/tools/tuner/metronome.ts';

const near = (value, expected, tolerance, what) => assert.ok(Math.abs(value - expected) <= tolerance, `${what}: ${value}, expected ${expected} ± ${tolerance}`);
const cents = (a, b) => 1200 * Math.log2(a / b);

/** `n` samples of a sine (plus overtones and noise if asked), a seeded random for the noise. */
function tone(hz, rate, n = 4096, { amp = 0.5, overtones = [], noise = 0, phase = 0.3 } = {}) {
  let s = 12345;
  const rand = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296) * 2 - 1;
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let v = Math.sin((2 * Math.PI * hz * i) / rate + phase);
    overtones.forEach((a, k) => (v += a * Math.sin((2 * Math.PI * hz * (k + 2) * i) / rate + k)));
    x[i] = amp * v + noise * rand();
  }
  return x;
}

test('YIN: E2, A4 and 1 kHz within a cent, at 48 and 44.1 kHz', () => {
  for (const rate of [48000, 44100]) {
    for (const hz of [82.41, 110, 196, 440, 659.26, 1000]) {
      const p = yin(tone(hz, rate), rate);
      assert.ok(p, `${hz} Hz at ${rate}: found`);
      near(cents(p.hz, hz), 0, 1, `${hz} Hz at ${rate} (cents)`);
      assert.ok(p.clarity > 0.9, `${hz}: clear (${p.clarity})`);
    }
  }
});

test('YIN: a bass’s low E1 needs the longer window', () => {
  const p = yin(tone(41.2, 48000, 4096), 48000);
  assert.ok(p);
  near(cents(p.hz, 41.2), 0, 1, 'E1');
});

test('YIN: with noise at −20 dB, and with strong overtones (no octave errors)', () => {
  const noisy = yin(tone(440, 48000, 4096, { amp: 0.5, noise: 0.05 }), 48000);
  assert.ok(noisy);
  near(cents(noisy.hz, 440), 0, 3, '440 in noise');
  // A plucked string: the second and third harmonics louder than the fundamental.
  const string = yin(tone(110, 48000, 4096, { amp: 0.25, overtones: [1.4, 1.1, 0.6, 0.4] }), 48000);
  assert.ok(string);
  near(cents(string.hz, 110), 0, 2, 'A2 with overtones');
  const e2 = yin(tone(82.41, 44100, 4096, { amp: 0.2, overtones: [0.9, 0.7, 0.5], noise: 0.02 }), 44100);
  assert.ok(e2);
  near(cents(e2.hz, 82.41), 0, 2, 'E2 with overtones and noise');
});

test('YIN: noise alone and silence give nothing', () => {
  let s = 99;
  const rand = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296) * 2 - 1;
  const white = Float32Array.from({ length: 4096 }, () => rand() * 0.3);
  assert.equal(yin(white, 48000), null);
  assert.equal(yin(new Float32Array(4096), 48000), null);
});

test('a short note in a window of silence: only its part is read (Chromium’s fake microphone beeps so)', () => {
  // 20 ms of a 400 Hz pulse (half-wave, 0 and 1), late in 4096 samples of silence at 48 kHz.
  for (const at of [0, 99, 2348, 3136]) {
    const x = new Float32Array(4096);
    for (let i = 0; i < 960; i++) x[at + i] = Math.floor(i / 60) % 2 === 0 ? 1 : 0;
    const part = sounding(x);
    assert.ok(part.length >= 900 && part.length <= 960, `${part.length} samples`);
    near(yin(part, 48000, { minHz: 30, maxHz: 2100 }).hz, 400, 0.5, `the beep at ${at}`);
  }
  const x = new Float32Array(4096);
  for (let i = 0; i < 960; i++) x[2348 + i] = Math.floor(i / 60) % 2 === 0 ? 1 : 0;
  assert.equal(yin(x, 48000), null, 'the whole window hides it');
  // A held note keeps the whole window; silence gives it back as it was.
  const held = tone(220, 48000);
  assert.equal(sounding(held).length, held.length);
  assert.equal(sounding(new Float32Array(4096)).length, 4096);
});

test('a Bluetooth headset in a call (16 kHz): the same 20 ms beep is long enough to read', () => {
  assert.equal(shortest(44100), 512);
  assert.equal(shortest(48000), 512);
  assert.equal(shortest(16000), 186);
  const x = new Float32Array(4096);
  // 400 Hz at 16 kHz: a period of 40 samples, 20 ms is 320.
  for (let i = 0; i < 320; i++) x[1200 + i] = Math.floor(i / 20) % 2 === 0 ? 1 : 0;
  const part = sounding(x);
  assert.ok(part.length >= shortest(16000) && part.length < 512, `${part.length} samples`);
  near(yin(part, 16000, { minHz: 30, maxHz: 2100 }).hz, 400, 0.5, 'the beep at 16 kHz');
});

test('notes: names, octaves, MIDI numbers, English and German', () => {
  assert.equal(label(69), 'A4');
  assert.equal(label(60), 'C4');
  assert.equal(label(40), 'E2');
  assert.equal(label(70), 'Bb4');
  assert.equal(label(71), 'B4');
  assert.equal(label(70, 'de'), 'B4', 'B flat is B in German');
  assert.equal(label(71, 'de'), 'H4', 'B is H');
  assert.equal(label(61, 'de'), 'Cis4');
  assert.equal(label(63, 'de'), 'Es4');
  assert.deepEqual(nameOf(23), { name: 'B', octave: 0 });
  assert.equal(parseNote('E2'), 40);
  assert.equal(parseNote('Bb3'), 58);
  assert.equal(parseNote('C#4'), 61);
  near(midiOf(440), 69, 1e-12, 'A4');
  near(hzOf(40), 82.4068892, 1e-6, 'E2');
  near(hzOf(69, 415), 415, 1e-12, 'baroque A');
});

test('reading: cents from the nearest semitone, A4 anywhere from 415 to 466', () => {
  const r = read(442, 440);
  assert.equal(r.name, 'A');
  assert.equal(r.octave, 4);
  near(r.cents, 7.85, 0.01, '442 against 440');
  near(read(442, 442).cents, 0, 1e-9, '442 against 442');
  const flat = read(hzOf(64) * 2 ** (-30 / 1200));
  assert.equal(label(flat.midi), 'E4');
  near(flat.cents, -30, 1e-9, '30 cents flat');
  // Half way rounds to the nearer side.
  assert.equal(read(hzOf(64.6)).midi, 65);
  // 415: A4 there is what 440 calls G#4/Ab4.
  assert.equal(label(read(415, 415).midi), 'A4');
  assert.equal(label(read(415, 440).midi), 'G#4');
  assert.equal(clampA4(400), 415);
  assert.equal(clampA4(470), 466);
  assert.equal(clampA4(432.04), 432);
  assert.equal(clampA4(NaN), 440);
  assert.equal(needle(-80), -50);
  assert.equal(needle(12.5), 12.5);
  assert.equal(IN_TUNE, 5);
});

test('reading: against an instrument’s nearest string, however far off', () => {
  assert.deepEqual(PRESETS.guitar.map((m) => label(m)), ['E2', 'A2', 'D3', 'G3', 'B3', 'E4']);
  assert.deepEqual(PRESETS.bass.map((m) => label(m)), ['E1', 'A1', 'D2', 'G2']);
  assert.deepEqual(PRESETS.ukulele.map((m) => label(m)), ['G4', 'C4', 'E4', 'A4']);
  assert.deepEqual(PRESETS.violin.map((m) => label(m)), ['G3', 'D4', 'A4', 'E5']);
  // A low E string a whole tone flat is still the E string, 200 cents under.
  const r = read(hzOf(38), 440, PRESETS.guitar);
  assert.equal(r.string, 0);
  assert.equal(label(r.midi), 'E2');
  near(r.cents, -200, 1e-9, 'a whole tone flat');
  // The B string slightly sharp.
  const b = read(hzOf(59.1), 440, PRESETS.guitar);
  assert.equal(b.string, 4);
  near(b.cents, 10, 1e-9, 'B3 +10');
  // In German the guitar's B string is H.
  assert.equal(read(hzOf(59), 440, PRESETS.guitar, 'de').name, 'H');
});

test('the gate’s level and the steadier', () => {
  near(rmsDb(tone(440, 48000, 4800, { amp: 1 })), -3.01, 0.05, 'a full-scale sine');
  assert.equal(rmsDb(new Float32Array(10)), -Infinity);
  assert.ok(GATES.low < GATES.mid && GATES.mid < GATES.high);
  const s = new Steady(5);
  for (const hz of [440, 441, 439, 440.5]) s.push(hz);
  near(s.value(), 440.5, 1e-9, 'median');
  // One reading an octave off is held back …
  near(s.push(880), 440.5, 1e-9, 'an octave jump waits');
  // … and a second one near it is taken.
  near(s.push(881), 881, 1, 'two agree');
  s.clear();
  assert.ok(Number.isNaN(s.value()));
});

test('metronome: the lookahead hands out each click once, on time', () => {
  const m = { bpm: 120, beats: 4, subdivisions: 1, accent: true };
  assert.equal(gap(m), 0.5);
  assert.equal(TIMER_MS, 25);
  assert.equal(AHEAD, 0.1);
  const s = new Schedule(1);
  const all = [];
  // A timer every 25 ms looking 100 ms ahead, for 2.4 s.
  for (let now = 0.9; now < 3.3; now += 0.025) all.push(...s.due(now + AHEAD, m));
  assert.deepEqual(
    all.map((c) => c.time),
    [1, 1.5, 2, 2.5, 3],
  );
  assert.deepEqual(
    all.map((c) => c.beat),
    [0, 1, 2, 3, 0],
  );
  assert.deepEqual(
    all.map((c) => c.accent),
    [true, false, false, false, true],
  );
});

test('metronome: subdivisions, no accent, one beat a bar', () => {
  const s = new Schedule(0);
  const clicks = s.due(1, { bpm: 60, beats: 3, subdivisions: 3, accent: true });
  assert.equal(clicks.length, 3);
  for (let i = 0; i < 3; i++) near(clicks[i].time, i / 3, 1e-9, `click ${i}`);
  assert.deepEqual(clicks.map((c) => c.sub), [0, 1, 2]);
  assert.deepEqual(clicks.map((c) => c.accent), [true, false, false]);
  const off = new Schedule(0).due(2, { bpm: 120, beats: 4, subdivisions: 1, accent: false });
  assert.ok(off.every((c) => !c.accent));
  const one = new Schedule(0).due(2, { bpm: 120, beats: 1, subdivisions: 1, accent: true });
  assert.ok(one.every((c) => !c.accent && c.beat === 0), 'a bar of one has no accent to make');
});

test('metronome: a tempo or bar changed while it runs applies from the next click', () => {
  const s = new Schedule(0);
  s.due(0.6, { bpm: 120, beats: 4, subdivisions: 1, accent: true }); // 0, 0.5
  const faster = s.due(1.6, { bpm: 240, beats: 4, subdivisions: 1, accent: true });
  assert.deepEqual(faster.map((c) => c.time), [1, 1.25, 1.5]);
  assert.deepEqual(faster.map((c) => c.beat), [2, 3, 0]);
  // Down to three a bar while on beat 3 of 4: the bar starts again.
  const t = new Schedule(0);
  t.due(1.1, { bpm: 120, beats: 4, subdivisions: 1, accent: true }); // beats 0 1 2, next is 3
  const three = t.due(2.6, { bpm: 120, beats: 3, subdivisions: 1, accent: true });
  assert.deepEqual(three.map((c) => c.time), [1.5, 2, 2.5]);
  assert.deepEqual(three.map((c) => c.beat), [0, 1, 2]);
});

test('metronome: after a sleep it skips what was missed, keeping the bar', () => {
  const m = { bpm: 120, beats: 4, subdivisions: 2, accent: true };
  const s = new Schedule(0);
  s.due(0.1, m); // the click at 0
  s.catchUp(3.1, m);
  near(s.next, 3.25, 1e-9, 'the next click after now');
  // 13 quarter-beats in: beat 6 of the run = bar 2, beat 2, second half.
  assert.equal(s.beat, 2);
  assert.equal(s.sub, 1);
  assert.equal(s.due(3.3, m)[0].time, 3.25);
});

test('tap tempo: the last four taps, a pause of two seconds starts over', () => {
  let taps = [];
  for (const t of [10, 10.5, 11, 11.5]) taps = tap(taps, t);
  assert.equal(tapBpm(taps), 120);
  taps = tap(taps, 12.1);
  assert.equal(taps.length, 4, 'four kept');
  assert.equal(tapBpm(taps), clampBpm(60 / ((12.1 - 10.5) / 3)));
  taps = tap(taps, 12.1 + TAP_RESET + 0.01);
  assert.deepEqual(taps, [14.11], 'a fresh start');
  assert.equal(tapBpm(taps), null);
  assert.equal(tapBpm(tap([0], 0.1)), 300, 'too fast stops at 300');
  assert.equal(tapBpm(tap([0], 1.9)), 32);
  assert.equal(clampBpm(20), 30);
  assert.equal(clampBpm(Number.NaN), 120);
  assert.equal(clampBeats(13), 12);
  assert.equal(clampSub(0), 1);
  assert.equal(tempoName(120), 'Allegro');
  assert.equal(tempoName(60), 'Larghetto');
  assert.equal(tempoName(90), 'Andante');
});
