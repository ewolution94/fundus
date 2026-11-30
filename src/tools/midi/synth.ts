// F-303's preview: a sketch of the music on a small synth in Web Audio, not its sound. Bass and
// melody on a filtered sawtooth, chords on a triangle, drums from noise and a falling sine. Notes
// are scheduled a little ahead of the clock, so the page can be busy without the music stumbling.

import { drumKind } from './gm.ts';
import type { Role } from './midi.ts';

export interface Voice {
  /** Seconds from the song's start. */
  at: number;
  dur: number;
  key: number;
  vel: number;
  role: Role;
}

const AHEAD = 0.18;
const EVERY = 30;
const MAX_VOICES = 64;

const hz = (key: number) => 440 * 2 ** ((key - 69) / 12);

export class Player {
  #ctx: AudioContext;
  #bus: GainNode;
  #noise: AudioBuffer;
  #voices: Voice[] = [];
  #next = 0;
  #zero = 0;
  #timer = 0;
  #sounding: { node: AudioScheduledSourceNode; gain: GainNode; end: number }[] = [];
  #end = 0;
  #onEnd: (() => void) | null = null;
  playing = false;

  constructor(ctx: AudioContext) {
    this.#ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 4;
    comp.attack.value = 0.004;
    comp.release.value = 0.15;
    this.#bus = ctx.createGain();
    this.#bus.gain.value = 0.7;
    this.#bus.connect(comp).connect(ctx.destination);
    this.#noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.#noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  /** Plays `voices` (sorted by `at`) from `from` seconds; `onEnd` when the last has rung out. */
  play(voices: Voice[], from: number, onEnd: () => void) {
    this.stop();
    this.#voices = voices;
    this.#next = voices.findIndex((v) => v.at >= from - 0.001);
    if (this.#next < 0) this.#next = voices.length;
    this.#zero = this.#ctx.currentTime + 0.06 - from;
    this.#end = voices.reduce((m, v) => Math.max(m, v.at + v.dur), from);
    this.#onEnd = onEnd;
    this.playing = true;
    this.#pump();
    this.#timer = window.setInterval(() => this.#pump(), EVERY);
  }

  /** Where the music is, in seconds from the song's start. */
  get position(): number {
    return this.#ctx.currentTime - this.#zero;
  }

  stop() {
    window.clearInterval(this.#timer);
    const now = this.#ctx.currentTime;
    for (const s of this.#sounding) {
      try {
        s.gain.gain.cancelScheduledValues(now);
        s.gain.gain.setTargetAtTime(0, now, 0.015);
        s.node.stop(now + 0.08);
      } catch {
        // already stopped
      }
    }
    this.#sounding = [];
    this.playing = false;
  }

  #pump() {
    const now = this.#ctx.currentTime;
    if (this.position > this.#end + 0.4) {
      this.stop();
      this.#onEnd?.();
      return;
    }
    this.#sounding = this.#sounding.filter((s) => s.end > now);
    while (this.#next < this.#voices.length) {
      const v = this.#voices[this.#next];
      const t = this.#zero + v.at;
      if (t > now + AHEAD) break;
      this.#next++;
      if (t < now - 0.05) continue;
      if (this.#sounding.length >= MAX_VOICES && v.role !== 'drums') continue;
      if (v.role === 'drums') this.#drum(v, t);
      else this.#tone(v, t);
    }
  }

  #keep(node: AudioScheduledSourceNode, gain: GainNode, end: number) {
    this.#sounding.push({ node, gain, end });
  }

  #tone(v: Voice, t: number) {
    const ctx = this.#ctx;
    const osc = ctx.createOscillator();
    osc.type = v.role === 'chords' ? 'triangle' : 'sawtooth';
    osc.frequency.value = hz(v.key);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = v.role === 'bass' ? 700 : v.role === 'chords' ? 2600 : 2200;
    filter.Q.value = 0.8;
    const g = ctx.createGain();
    const peak = (v.vel / 127) ** 1.4 * (v.role === 'chords' ? 0.11 : v.role === 'bass' ? 0.24 : 0.16);
    const dur = Math.max(0.04, Math.min(v.dur, 12));
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.008);
    g.gain.setTargetAtTime(peak * 0.65, t + 0.008, 0.09);
    g.gain.setTargetAtTime(0, t + dur, 0.035);
    osc.connect(filter).connect(g).connect(this.#bus);
    osc.start(t);
    osc.stop(t + dur + 0.25);
    this.#keep(osc, g, t + dur + 0.25);
  }

  #noiseHit(t: number, type: BiquadFilterType, freq: number, q: number, level: number, decay: number) {
    const ctx = this.#ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.#noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(level, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + decay);
    src.connect(filter).connect(g).connect(this.#bus);
    src.start(t, Math.random() * 0.5);
    src.stop(t + decay + 0.02);
    this.#keep(src, g, t + decay + 0.02);
    return g;
  }

  #sine(t: number, from: number, to: number, drop: number, level: number, decay: number) {
    const ctx = this.#ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + drop);
    const g = ctx.createGain();
    g.gain.setValueAtTime(level, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + decay);
    osc.connect(g).connect(this.#bus);
    osc.start(t);
    osc.stop(t + decay + 0.02);
    this.#keep(osc, g, t + decay + 0.02);
  }

  #drum(v: Voice, t: number) {
    const a = (v.vel / 127) ** 1.2;
    switch (drumKind(v.key)) {
      case 'kick':
        this.#sine(t, 160, 45, 0.11, 0.95 * a, 0.36);
        break;
      case 'snare':
        this.#noiseHit(t, 'bandpass', 1800, 0.7, 0.55 * a, 0.18);
        this.#sine(t, 220, 160, 0.05, 0.3 * a, 0.09);
        break;
      case 'clap': {
        const g = this.#noiseHit(t, 'bandpass', 1300, 1.1, 0.6 * a, 0.22);
        // Three quick slaps, then the tail.
        g.gain.setValueAtTime(0.6 * a, t);
        g.gain.setValueAtTime(0.15 * a, t + 0.009);
        g.gain.setValueAtTime(0.6 * a, t + 0.011);
        g.gain.setValueAtTime(0.15 * a, t + 0.02);
        g.gain.setValueAtTime(0.55 * a, t + 0.022);
        g.gain.exponentialRampToValueAtTime(0.0008, t + 0.22);
        break;
      }
      case 'hat':
        this.#noiseHit(t, 'highpass', 7500, 0.7, 0.28 * a, 0.05);
        break;
      case 'open':
        this.#noiseHit(t, 'highpass', 7000, 0.7, 0.26 * a, 0.32);
        break;
      case 'tom': {
        const f = 90 + Math.max(0, v.key - 40) * 11;
        this.#sine(t, f, f * 0.6, 0.18, 0.6 * a, 0.32);
        break;
      }
      case 'cymbal':
        this.#noiseHit(t, 'highpass', 5000, 0.6, 0.22 * a, 1.1);
        break;
      default:
        this.#noiseHit(t, 'bandpass', 3000, 2, 0.3 * a, 0.035);
    }
  }
}
