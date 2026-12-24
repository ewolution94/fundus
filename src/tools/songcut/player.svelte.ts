// The song played from its decoded samples, so a cut starts and stops on the very sample and its fades
// are heard as they'll be saved (an <audio> seeks an MP3 only roughly). One thing plays at a time: on
// from the playhead, or the part kept.

import { unlockAudio } from '../../lib/sound.ts';
import { fitFades, type Fades, type Span } from './songcut.ts';

export class SongPlayer {
  /** The playhead, in seconds; it follows what's heard. */
  head = $state(0);
  playing = $state<'on' | 'cut' | null>(null);
  /** This browser wouldn't start its sound. */
  failed = $state(false);

  #buffer: AudioBuffer | null = null;
  #node: AudioBufferSourceNode | null = null;
  #gain: GainNode | null = null;
  #context: AudioContext | null = null;
  /** The context's clock when the song would have been at 0. */
  #zero = 0;
  #until = 0;
  /** Where the playhead goes once the part has played: back to its start. */
  #after: number | null = null;
  #frame = 0;
  #asked = 0;

  load(buffer: AudioBuffer | null) {
    this.pause();
    this.#buffer = buffer;
    this.head = 0;
  }

  get duration() {
    return this.#buffer?.duration ?? 0;
  }

  /** On from the playhead (from the start again at the very end), to the end or to `until`. */
  on(until: number | null = null) {
    const from = this.head >= this.duration - 0.05 ? 0 : this.head;
    return this.#start('on', from, until !== null && from < until - 0.05 ? until : this.duration, { in: 0, out: 0 }, null);
  }

  /** The part kept, with its fades, from its start or from `at` inside it. */
  cut(span: Span, fades: Fades, at = span.start) {
    const from = at > span.start && at < span.end - 0.05 ? at : span.start;
    return this.#start('cut', from, span.end, fades, span);
  }

  async #start(what: 'on' | 'cut', from: number, until: number, fades: Fades, span: Span | null) {
    this.pause();
    this.failed = false;
    const buffer = this.#buffer;
    if (!buffer) return;
    // Straight from the tap: iOS starts sound only then.
    const ctx = unlockAudio({ playback: true });
    if (!ctx) {
      this.failed = true;
      return;
    }
    const asked = ++this.#asked;
    this.playing = what;
    this.head = from;
    for (let i = 0; i < 40 && ctx.state !== 'running'; i++) await new Promise((resolve) => setTimeout(resolve, 25));
    if (asked !== this.#asked) return;
    if (ctx.state !== 'running') {
      this.playing = null;
      this.failed = true;
      return;
    }
    const node = ctx.createBufferSource();
    const gain = ctx.createGain();
    node.buffer = buffer;
    node.connect(gain).connect(ctx.destination);
    const at = ctx.currentTime + 0.02;
    if (span) {
      const length = span.end - span.start;
      const f = fitFades(fades, length);
      const into = from - span.start;
      // Two ramps that never overlap (fitFades), each joined wherever playing starts.
      gain.gain.setValueAtTime(f.in > 0 ? Math.min(1, into / f.in) : 1, at);
      if (f.in > into) gain.gain.linearRampToValueAtTime(1, at + f.in - into);
      if (f.out > 0) {
        const down = length - f.out - into;
        if (down >= 0) gain.gain.setValueAtTime(1, at + down);
        else gain.gain.setValueAtTime((length - into) / f.out, at);
        gain.gain.linearRampToValueAtTime(0, at + length - into);
      }
    }
    node.start(at, from, Math.max(0.01, until - from));
    this.#node = node;
    this.#gain = gain;
    this.#context = ctx;
    this.#zero = at - from;
    this.#until = until;
    this.#after = span ? span.start : null;
    this.#frame = requestAnimationFrame(this.#tick);
    // A hidden page gets no frames: the end still stops it.
    node.onended = () => this.#node === node && this.#finish();
  }

  #tick = () => {
    if (!this.playing || !this.#context) return;
    const late = this.#context.outputLatency || 0;
    this.head = Math.min(this.#until, Math.max(this.head, this.#context.currentTime - late - this.#zero));
    this.#frame = requestAnimationFrame(this.#tick);
  };

  #finish() {
    const until = this.#until;
    const after = this.#after;
    this.pause();
    this.head = after ?? until;
  }

  pause() {
    this.#asked++;
    cancelAnimationFrame(this.#frame);
    const node = this.#node;
    this.#node = null;
    if (node) {
      node.onended = null;
      try {
        node.stop();
      } catch {
        // It had ended.
      }
      node.disconnect();
      this.#gain?.disconnect();
    }
    this.#gain = null;
    this.playing = null;
  }

  /** The playhead to `t`; what plays stops. */
  seek(t: number) {
    if (this.playing) this.pause();
    this.head = Math.min(this.duration, Math.max(0, t));
  }
}
