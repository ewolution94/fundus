// How Loudness measures and normalises: ITU-R BS.1770-4 and EBU R128 in plain TypeScript with
// erasable types and no DOM, so the tests run it on generated signals (EBU Tech 3341 and 3342's
// cases) as it is.
//
// The sound is K-weighted (a high shelf and a high pass), squared and summed in 100 ms segments per
// channel, each channel weighted (1.0 for left, right and centre, 1.41 for the surrounds, nothing for
// the LFE). From the segments: momentary loudness (400 ms windows), short-term (3 s), integrated (400 ms
// blocks overlapping by 75 %, gated at −70 LUFS and then 10 LU under the level of what's left) and the
// loudness range (EBU Tech 3342: short-term values gated at −70 LUFS and 20 LU under, the 10th to the
// 95th percentile). The true peak is read at four times the sample rate with BS.1770-4 Annex 2's
// polyphase filter. Normalising is gain only: the true peak stays under a ceiling, and when the gain
// would push it over, the gain stops there (no limiter).

import type { DecimalMark } from '../../lib/numbers.ts';
import { formatNumber } from '../../lib/numbers.ts';

/** Everything is decoded at this rate, so the standard's own coefficients apply, and saved at it. */
export const RATE = 48000;

// ── K-weighting ─────────────────────────────────────────────────────────────────────────

/** A biquad, normalised (a0 = 1). */
export interface Biquad {
  b0: number;
  b1: number;
  b2: number;
  a1: number;
  a2: number;
}

/** BS.1770-4's two stages at 48 kHz, as printed in the standard. */
const SHELF_48K: Biquad = { b0: 1.53512485958697, b1: -2.69169618940638, b2: 1.19839281085285, a1: -1.69065929318241, a2: 0.73248077421585 };
const HIGHPASS_48K: Biquad = { b0: 1, b1: -2, b2: 1, a1: -1.99004745483398, a2: 0.99007225036621 };

/**
 * The K-weighting stages at any rate: the standard's at 48 kHz; at another rate the same analogue
 * prototypes (a shelf of +4 dB around 1.68 kHz, a high pass at 38 Hz) through the bilinear transform,
 * which gives the printed 48 kHz coefficients back to nine places (pyloudnorm and libebur128 do it so).
 */
export function kWeighting(rate: number): [Biquad, Biquad] {
  if (rate === 48000) return [SHELF_48K, HIGHPASS_48K];
  // The shelf.
  let f0 = 1681.974450955533;
  const G = 3.999843853973347;
  let Q = 0.7071752369554196;
  let K = Math.tan((Math.PI * f0) / rate);
  const Vh = 10 ** (G / 20);
  const Vb = Vh ** 0.4996667741545416;
  let a0 = 1 + K / Q + K * K;
  const shelf: Biquad = {
    b0: (Vh + (Vb * K) / Q + K * K) / a0,
    b1: (2 * (K * K - Vh)) / a0,
    b2: (Vh - (Vb * K) / Q + K * K) / a0,
    a1: (2 * (K * K - 1)) / a0,
    a2: (1 - K / Q + K * K) / a0,
  };
  // The high pass (RLB weighting).
  f0 = 38.13547087602444;
  Q = 0.5003270373238773;
  K = Math.tan((Math.PI * f0) / rate);
  a0 = 1 + K / Q + K * K;
  const highpass: Biquad = { b0: 1, b1: -2, b2: 1, a1: (2 * (K * K - 1)) / a0, a2: (1 - K / Q + K * K) / a0 };
  return [shelf, highpass];
}

/**
 * Each channel's weight, in Web Audio's channel order: mono and stereo 1.0; 5.0 is L R C SL SR, 5.1
 * L R C LFE SL SR (the LFE left out), quad L R SL SR; anything else counts every channel once.
 */
export function weights(channels: number): number[] {
  if (channels === 4) return [1, 1, 1.41, 1.41];
  if (channels === 5) return [1, 1, 1, 1.41, 1.41];
  if (channels === 6) return [1, 1, 1, 0, 1.41, 1.41];
  return Array.from({ length: channels }, () => 1);
}

/** −0.691 + 10 log10 of a weighted mean square: the loudness of it in LUFS (−Infinity for silence). */
export const lufs = (power: number) => (power > 0 ? -0.691 + 10 * Math.log10(power) : -Infinity);

/** A level (0–1) in dB. */
export const db = (linear: number) => (linear > 0 ? 20 * Math.log10(linear) : -Infinity);

// ── The meter ───────────────────────────────────────────────────────────────────────────

/** What the meter found. Loudness in LUFS, peaks in dBFS / dBTP, the range in LU. */
export interface Loudness {
  integrated: number;
  range: number;
  momentaryMax: number;
  shortTermMax: number;
  samplePeak: number;
  truePeak: number;
  /** Short-term loudness every 100 ms, at each window's end (the first 3 s over what's there). */
  shortTerm: Float32Array;
  seconds: number;
  channels: number;
}

const ABSOLUTE_GATE = -70;
const RELATIVE_GATE = -10;
const RANGE_GATE = -20;

/**
 * K-weighted power in 100 ms segments, fed a slice at a time (a long sound is never copied, and the
 * page gets a turn between slices), plus the sample peak.
 */
export class Meter {
  readonly channels: number;
  readonly rate: number;
  /** Samples per 100 ms segment. */
  readonly segment: number;
  /** The weighted mean square of each whole segment so far. */
  readonly segments: number[] = [];
  samples = 0;
  peak = 0;
  private readonly stages: [Biquad, Biquad];
  private readonly g: number[];
  /** Per channel: stage 1's x1 x2 y1 y2, stage 2's x1 x2 y1 y2. */
  private readonly state: Float64Array[];
  private readonly sums: Float64Array;
  private fill = 0;

  constructor(channels: number, rate = RATE) {
    this.channels = channels;
    this.rate = rate;
    this.segment = Math.round(rate / 10);
    this.stages = kWeighting(rate);
    this.g = weights(channels);
    this.state = Array.from({ length: channels }, () => new Float64Array(8));
    this.sums = new Float64Array(channels);
  }

  /** Samples [from, to) of every channel. */
  add(channels: Float32Array[], from = 0, to = channels[0]?.length ?? 0) {
    const n = Math.max(0, to - from);
    if (!n) return;
    const seg = this.segment;
    const total = this.fill + n;
    const whole = Math.floor(total / seg);
    const out = new Float64Array(whole);
    const [s, h] = this.stages;
    let peak = this.peak;
    for (let c = 0; c < this.channels; c++) {
      const x = channels[c];
      const g = this.g[c];
      const st = this.state[c];
      let [p1, p2, q1, q2, r1, r2, t1, t2] = st;
      let sum = this.sums[c];
      let fill = this.fill;
      let k = 0;
      for (let i = from; i < to; i++) {
        const v = x[i];
        const a = v < 0 ? -v : v;
        if (a > peak) peak = a;
        const y = s.b0 * v + s.b1 * p1 + s.b2 * p2 - s.a1 * q1 - s.a2 * q2;
        p2 = p1;
        p1 = v;
        q2 = q1;
        q1 = y;
        const z = h.b0 * y + h.b1 * r1 + h.b2 * r2 - h.a1 * t1 - h.a2 * t2;
        r2 = r1;
        r1 = y;
        t2 = t1;
        t1 = z;
        sum += z * z;
        if (++fill === seg) {
          out[k++] += (g * sum) / seg;
          sum = 0;
          fill = 0;
        }
      }
      // Denormals would slow the filters down in long silences.
      const tiny = (u: number) => (u > -1e-25 && u < 1e-25 ? 0 : u);
      st.set([tiny(p1), tiny(p2), tiny(q1), tiny(q2), tiny(r1), tiny(r2), tiny(t1), tiny(t2)]);
      this.sums[c] = sum;
    }
    for (let k = 0; k < whole; k++) this.segments.push(out[k]);
    this.fill = total % seg;
    this.samples += n;
    this.peak = peak;
  }

  /** Everything from the segments; `truePeak` (linear) from a PeakMeter that read the same sound. */
  result(truePeak = this.peak): Loudness {
    return measure(this.segments, {
      samplePeak: this.peak,
      truePeak: Math.max(truePeak, this.peak),
      seconds: this.samples / this.rate,
      channels: this.channels,
    });
  }
}

/** Mean of segments [from, to). */
function mean(seg: ArrayLike<number>, from: number, to: number): number {
  let s = 0;
  for (let i = from; i < to; i++) s += seg[i];
  return to > from ? s / (to - from) : 0;
}

/** The p-th fraction of sorted values, at the nearest rank (EBU Tech 3342's pseudo code). */
function percentile(sorted: number[], p: number): number {
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * p)))];
}

/** Integrated loudness, range, maxima and the short-term curve from 100 ms segments. */
export function measure(segments: ArrayLike<number>, facts: { samplePeak: number; truePeak: number; seconds: number; channels: number }): Loudness {
  const n = segments.length;
  // 400 ms blocks every 100 ms: momentary loudness, and the blocks the integrated loudness gates.
  const blocks: number[] = [];
  let momentaryMax = -Infinity;
  for (let j = 0; j + 4 <= n; j++) {
    const z = (segments[j] + segments[j + 1] + segments[j + 2] + segments[j + 3]) / 4;
    blocks.push(z);
    const l = lufs(z);
    if (l > momentaryMax) momentaryMax = l;
  }
  const integrated = gated(blocks, RELATIVE_GATE).level;

  // Short-term: 3 s windows every 100 ms. The curve starts at once (over what's there, from 400 ms);
  // the maximum and the range take whole windows only.
  const shortTerm = new Float32Array(n);
  const whole: number[] = [];
  let run = 0;
  for (let k = 0; k < n; k++) {
    run += segments[k];
    if (k >= 30) run -= segments[k - 30];
    const count = Math.min(30, k + 1);
    shortTerm[k] = count >= 4 ? lufs(Math.max(0, run) / count) : -Infinity;
    if (count === 30) whole.push(mean(segments, k - 29, k + 1));
  }
  let shortTermMax = -Infinity;
  for (const z of whole) shortTermMax = Math.max(shortTermMax, lufs(z));

  // The loudness range (EBU Tech 3342).
  const { kept } = gated(whole, RANGE_GATE);
  const levels = kept.map(lufs).sort((a, b) => a - b);
  const range = levels.length ? percentile(levels, 0.95) - percentile(levels, 0.1) : 0;

  return {
    integrated,
    range,
    momentaryMax,
    shortTermMax,
    samplePeak: db(facts.samplePeak),
    truePeak: db(facts.truePeak),
    shortTerm,
    seconds: facts.seconds,
    channels: facts.channels,
  };
}

/** The two-stage gate: blocks over −70 LUFS, then those over `relative` LU under their level. */
function gated(blocks: number[], relative: number): { level: number; kept: number[] } {
  const loud = blocks.filter((z) => lufs(z) > ABSOLUTE_GATE);
  if (!loud.length) return { level: -Infinity, kept: [] };
  const gate = lufs(mean(loud, 0, loud.length)) + relative;
  const kept = loud.filter((z) => lufs(z) > gate);
  return { level: kept.length ? lufs(mean(kept, 0, kept.length)) : -Infinity, kept };
}

// ── True peak ───────────────────────────────────────────────────────────────────────────

/** BS.1770-4 Annex 2: the four phases of the 48-tap interpolating filter for 4× oversampling. */
export const PHASES: Float64Array[] = [
  [0.001708984375, 0.010986328125, -0.0196533203125, 0.033203125, -0.0594482421875, 0.1373291015625, 0.97216796875, -0.102294921875, 0.0476074218750, -0.026611328125, 0.014892578125, -0.00830078125],
  [-0.0291748046875, 0.029296875, -0.0517578125, 0.0891113281250, -0.166503906250, 0.465087890625, 0.77978515625, -0.2003173828125, 0.1015625, -0.0582275390625, 0.0330810546875, -0.0189208984375],
  [-0.0189208984375, 0.0330810546875, -0.0582275390625, 0.1015625, -0.2003173828125, 0.77978515625, 0.465087890625, -0.166503906250, 0.0891113281250, -0.0517578125, 0.029296875, -0.0291748046875],
  [-0.00830078125, 0.014892578125, -0.026611328125, 0.0476074218750, -0.102294921875, 0.97216796875, 0.1373291015625, -0.0594482421875, 0.033203125, -0.0196533203125, 0.010986328125, 0.001708984375],
].map((p) => Float64Array.from(p));

const TAPS = 12;
/** No phase can make more of a stretch than this times its loudest sample. */
const REACH = Math.max(...PHASES.map((p) => p.reduce((s, v) => s + Math.abs(v), 0)));
/** The oversampling works through the sound in blocks of this many samples; a block whose
 *  neighbourhood can't beat the peak found so far is skipped (most of a quiet passage). */
const BLOCK = 32;

/**
 * The true peak (linear), fed a slice at a time like the Meter. Start it at the sample peak (`floor`)
 * and only stretches that could beat it are oversampled.
 */
export class PeakMeter {
  readonly channels: number;
  max: number;
  /** Per channel, the last TAPS − 1 samples before the next slice. */
  private readonly history: Float32Array[];

  constructor(channels: number, floor = 0) {
    this.channels = channels;
    this.max = floor;
    this.history = Array.from({ length: channels }, () => new Float32Array(TAPS - 1));
  }

  add(channels: Float32Array[], from = 0, to = channels[0]?.length ?? 0) {
    const n = Math.max(0, to - from);
    if (!n) return;
    const H = TAPS - 1;
    const [h0, h1, h2, h3] = PHASES;
    let max = this.max;
    for (let c = 0; c < this.channels; c++) {
      // The slice with what came before it in front: buf[i + H] is sample from + i.
      const buf = new Float32Array(H + n);
      buf.set(this.history[c], 0);
      buf.set(channels[c].subarray(from, to), H);
      for (let start = 0; start < n; start += BLOCK) {
        const end = Math.min(n, start + BLOCK);
        // The samples these outputs read: buf[start .. end + H).
        let local = 0;
        for (let j = start; j < end + H; j++) {
          const a = buf[j] < 0 ? -buf[j] : buf[j];
          if (a > local) local = a;
        }
        if (local * REACH <= max) continue;
        for (let i = start; i < end; i++) {
          // y_p[n] = Σ h_p[k] · x[n − k]; x[n − k] is buf[i + H − k].
          let y0 = 0;
          let y1 = 0;
          let y2 = 0;
          let y3 = 0;
          for (let k = 0; k < TAPS; k++) {
            const x = buf[i + H - k];
            y0 += h0[k] * x;
            y1 += h1[k] * x;
            y2 += h2[k] * x;
            y3 += h3[k] * x;
          }
          if (y0 < 0) y0 = -y0;
          if (y1 < 0) y1 = -y1;
          if (y2 < 0) y2 = -y2;
          if (y3 < 0) y3 = -y3;
          if (y0 > max) max = y0;
          if (y1 > max) max = y1;
          if (y2 > max) max = y2;
          if (y3 > max) max = y3;
        }
      }
      this.history[c] = buf.slice(buf.length - H);
    }
    this.max = max;
  }
}

/** Measures whole channels in one go (the tests; the tool feeds slices with a turn between). */
export function loudnessOf(channels: Float32Array[], rate = RATE): Loudness {
  const meter = new Meter(channels.length, rate);
  meter.add(channels);
  const peaks = new PeakMeter(channels.length, meter.peak);
  peaks.add(channels);
  return meter.result(peaks.max);
}

// ── Normalising ─────────────────────────────────────────────────────────────────────────

/** The targets offered, in LUFS, and the words for who asks for each. */
export const TARGETS = [
  { value: -14, id: 'streaming' },
  { value: -16, id: 'podcast' },
  { value: -23, id: 'broadcast' },
] as const;

/** The true peak a normalised file stays under (what Spotify asks for, and what MP3 needs). */
export const CEILING = -1;
/** A target of your own: from here … */
export const MIN_TARGET = -40;
/** … to here. */
export const MAX_TARGET = -5;

/** A typed target: "−18", "-18", "18" (a loudness target is always under zero), "−18,5"; NaN when
 *  it isn't a number or is outside the range. */
export function readTarget(value: number): number {
  if (!Number.isFinite(value)) return NaN;
  const v = -Math.abs(value);
  return v >= MIN_TARGET && v <= MAX_TARGET ? Math.round(v * 10) / 10 : NaN;
}

export interface Plan {
  /** The gain applied, in dB. */
  gain: number;
  /** The loudness it will have. */
  result: number;
  /** Its true peak after the gain. */
  peak: number;
  /** How far under the target it stays, in LU (0 when it gets there). */
  short: number;
}

/**
 * The gain that brings `measured` to `target`, unless that would push the true peak over `ceiling`:
 * then the gain that puts the peak right at it, and how far short that stays. A sound too quiet to
 * measure gets no plan.
 */
export function plan(measured: Pick<Loudness, 'integrated' | 'truePeak'>, target: number, ceiling = CEILING): Plan | null {
  if (!Number.isFinite(measured.integrated) || !Number.isFinite(target)) return null;
  let gain = target - measured.integrated;
  if (Number.isFinite(measured.truePeak) && measured.truePeak + gain > ceiling) gain = ceiling - measured.truePeak;
  const result = measured.integrated + gain;
  const short = target - result;
  return { gain, result, peak: measured.truePeak + gain, short: short < 0.05 ? 0 : short };
}

/** dB as a linear factor. */
export const factor = (gainDb: number) => 10 ** (gainDb / 20);

// ── Samples out ─────────────────────────────────────────────────────────────────────────

export type Depth = 16 | 24;

/** A small, quick, repeatable random source (xorshift32), for the dither. */
export function noise(seed = 0x9e3779b9): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

/**
 * Samples [from, to) times `gain`, as 16-bit integers with triangular dither (one step either way, so
 * a fade's tail turns into faint noise instead of steps), clipped.
 */
export function toInt16(x: Float32Array, from: number, to: number, gain: number, random: () => number): Int16Array {
  const out = new Int16Array(Math.max(0, to - from));
  for (let i = 0; i < out.length; i++) {
    const v = x[from + i] * gain * 32767 + (random() - random());
    const r = Math.round(v);
    out[i] = r > 32767 ? 32767 : r < -32768 ? -32768 : r;
  }
  return out;
}

/** Interleaved little-endian PCM bytes for samples [from, to) of every channel, times `gain`. */
export function pcmBytes(channels: Float32Array[], from: number, to: number, gain: number, depth: Depth, random: () => number): Uint8Array {
  const n = Math.max(0, to - from);
  const k = channels.length;
  const width = depth / 8;
  const out = new Uint8Array(n * k * width);
  if (depth === 16) {
    const v = new DataView(out.buffer);
    for (let c = 0; c < k; c++) {
      const ints = toInt16(channels[c], from, to, gain, random);
      for (let i = 0; i < n; i++) v.setInt16((i * k + c) * 2, ints[i], true);
    }
    return out;
  }
  const scale = 8388607 * gain;
  for (let c = 0; c < k; c++) {
    const x = channels[c];
    for (let i = 0; i < n; i++) {
      let r = Math.round(x[from + i] * scale);
      if (r > 8388607) r = 8388607;
      else if (r < -8388608) r = -8388608;
      const at = (i * k + c) * 3;
      out[at] = r & 0xff;
      out[at + 1] = (r >> 8) & 0xff;
      out[at + 2] = (r >> 16) & 0xff;
    }
  }
  return out;
}

/** Which speakers each channel count means (WAVE_FORMAT_EXTENSIBLE's mask), in Web Audio's order. */
const MASKS: Record<number, number> = { 1: 0x4, 2: 0x3, 3: 0x7, 4: 0x603, 5: 0x607, 6: 0x60f };

/**
 * A WAV's head for `dataBytes` of PCM: the plain 44-byte one for 16-bit mono and stereo, the
 * extensible one (68 bytes, with the speakers named) for 24 bits or more than two channels, as
 * ffmpeg writes them.
 */
export function wavHeader(dataBytes: number, channels: number, depth: Depth, rate = RATE): Uint8Array {
  const extensible = depth > 16 || channels > 2;
  const fmt = extensible ? 40 : 16;
  const size = 12 + 8 + fmt + 8;
  const b = new Uint8Array(size);
  const v = new DataView(b.buffer);
  const ascii = (at: number, s: string) => [...s].forEach((c, i) => (b[at + i] = c.charCodeAt(0)));
  const align = (channels * depth) / 8;
  ascii(0, 'RIFF');
  v.setUint32(4, size - 8 + dataBytes + (dataBytes % 2), true);
  ascii(8, 'WAVE');
  ascii(12, 'fmt ');
  v.setUint32(16, fmt, true);
  v.setUint16(20, extensible ? 0xfffe : 1, true);
  v.setUint16(22, channels, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * align, true);
  v.setUint16(32, align, true);
  v.setUint16(34, depth, true);
  if (extensible) {
    v.setUint16(36, 22, true);
    v.setUint16(38, depth, true);
    v.setUint32(40, MASKS[channels] ?? 0, true);
    // KSDATAFORMAT_SUBTYPE_PCM: 00000001-0000-0010-8000-00aa00389b71.
    b.set([0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x10, 0x00, 0x80, 0x00, 0x00, 0xaa, 0x00, 0x38, 0x9b, 0x71], 44);
  }
  ascii(size - 8, 'data');
  v.setUint32(size - 4, dataBytes, true);
  return b;
}

/** A whole WAV in one go (the tests; the tool writes it a slice at a time, the same way). */
export function wav(channels: Float32Array[], gain: number, depth: Depth, rate = RATE, seed?: number): Uint8Array {
  const n = channels[0]?.length ?? 0;
  const data = pcmBytes(channels, 0, n, gain, depth, noise(seed));
  const head = wavHeader(data.length, channels.length, depth, rate);
  const out = new Uint8Array(head.length + data.length + (data.length % 2));
  out.set(head);
  out.set(data, head.length);
  return out;
}

export const BITRATES = [192, 256, 320] as const;
export type Kbps = (typeof BITRATES)[number];
export type Format = 'wav' | 'mp3';

// ── Length ──────────────────────────────────────────────────────────────────────────────

/** The longest sound worked on at once, in minutes. A decoded minute of stereo at 48 kHz holds 23 MB,
 *  and a 24-bit WAV of it 17 MB more. */
export const LIMIT = { phone: 15, computer: 60 } as const;

/** The length in minutes when it's over this device's limit (whole minutes, or a tenth more when
 *  that's all it's over by), null when it fits or isn't known. */
export function overLimit(seconds: number, phone: boolean): number | null {
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  const limit = phone ? LIMIT.phone : LIMIT.computer;
  const minutes = seconds / 60;
  if (minutes <= limit) return null;
  return Math.round(minutes) > limit ? Math.round(minutes) : Math.max(limit + 0.1, Math.ceil(minutes * 10) / 10);
}

// ── Words ───────────────────────────────────────────────────────────────────────────────

/** A level to a tenth, with the setting's decimal mark and a real minus: "−14.2". */
export const level = (value: number, mark: DecimalMark) => (Number.isFinite(value) ? formatNumber(Math.round(value * 10) / 10, mark, { min: 1, max: 1, group: false }) : '–');

/** A gain with its sign: "+3.2", "−1.0", "±0.0". */
export function signed(value: number, mark: DecimalMark): string {
  if (!Number.isFinite(value)) return '–';
  const r = Math.round(value * 10) / 10;
  return `${r > 0 ? '+' : r === 0 ? '±' : ''}${formatNumber(r === 0 ? 0 : r, mark, { min: 1, max: 1, group: false })}`;
}

/** The saved name's suffix: what it was made for ("14lufs" for −14). */
export const suffixFor = (target: number) => `${String(Math.abs(target)).replace('.', '_')}lufs`;

/** "1:05", "12:00": a time on the graph's axis. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** The time axis's step, in seconds: about `ticks` labels across. */
export function tickStep(seconds: number, ticks = 5): number {
  const raw = seconds / Math.max(1, ticks);
  for (const s of [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600]) if (s >= raw) return s;
  return 3600;
}
