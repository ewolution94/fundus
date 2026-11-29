// The browser's side of Loudness: a sound decoded at 48 kHz (a video's sound too; both engines'
// decodeAudioData read MP4), measured a slice at a time with a turn for the page between slices, and
// written out with its gain as WAV (here) or MP3 (Convert audio's LAME worker, fed a slice at a time).

import { startWorker, lame, probe, isPhone, soundAlone } from '../audio/media.ts';
import { Meter, PeakMeter, RATE, factor, noise, pcmBytes, toInt16, wavHeader, type Depth, type Loudness } from './loudness.ts';

export { probe, isPhone };

/** About 5.5 s of sound: quick to work on, and the page gets a turn between slices. */
const SLICE = 1 << 18;

/** Thrown when the options changed under a job: nobody wants its result any more. */
export class Stale extends Error {}

/** Why a file wasn't worked on: the browser can't read its sound, or it's longer than this device
 *  takes at once (`minutes`). */
export class Problem extends Error {
  code: 'unreadable' | 'tooLong';
  minutes: number;
  constructor(code: 'unreadable' | 'tooLong', minutes = 0) {
    super(code);
    this.code = code;
    this.minutes = minutes;
  }
}

const breathe = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** The sound decoded and resampled to 48 kHz, its channels as they are. */
export async function decode(file: Blob): Promise<AudioBuffer> {
  let buffer: AudioBuffer;
  try {
    // A big video's sound alone: the whole of a phone video in memory closes the page.
    buffer = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await (await soundAlone(file)).arrayBuffer());
  } catch {
    throw new Problem('unreadable');
  }
  if (!buffer.length) throw new Problem('unreadable');
  return buffer;
}

export const channelsOf = (buffer: AudioBuffer) => Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));

export interface Run {
  stale: () => boolean;
  /** 0–1. */
  progress: (done: number) => void;
}

/** Loudness, range, maxima and peaks of the whole sound: the K-weighted pass first (it finds the
 *  sample peak), then the oversampled one, which skips what can't beat it. */
export async function measure(channels: Float32Array[], { stale, progress }: Run): Promise<Loudness> {
  const n = channels[0]?.length ?? 0;
  const meter = new Meter(channels.length, RATE);
  for (let at = 0; at < n; at += SLICE) {
    if (stale()) throw new Stale();
    meter.add(channels, at, Math.min(n, at + SLICE));
    progress((0.4 * Math.min(n, at + SLICE)) / Math.max(1, n));
    await breathe();
  }
  const peaks = new PeakMeter(channels.length, meter.peak);
  for (let at = 0; at < n; at += SLICE) {
    if (stale()) throw new Stale();
    peaks.add(channels, at, Math.min(n, at + SLICE));
    progress(0.4 + (0.6 * Math.min(n, at + SLICE)) / Math.max(1, n));
    await breathe();
  }
  return meter.result(peaks.max);
}

/** The sound with `gain` dB as a WAV of 16 bits (dithered) or 24, every channel kept. Each slice goes
 *  into a Blob of its own as it's made. */
export async function toWav(channels: Float32Array[], gain: number, depth: Depth, { stale, progress }: Run): Promise<Blob> {
  const n = channels[0]?.length ?? 0;
  const dataBytes = n * channels.length * (depth / 8);
  const parts: BlobPart[] = [wavHeader(dataBytes, channels.length, depth) as BlobPart];
  const g = factor(gain);
  const random = noise();
  for (let at = 0; at < n; at += SLICE) {
    if (stale()) throw new Stale();
    const end = Math.min(n, at + SLICE);
    parts.push(pcmBytes(channels, at, end, g, depth, random) as BlobPart);
    progress(end / Math.max(1, n));
    await breathe();
  }
  if (dataBytes % 2) parts.push(new Uint8Array(1));
  return new Blob(parts, { type: 'audio/wav' });
}

/** The sound with `gain` dB as a constant-bitrate MP3 at 48 kHz, mono or stereo, by LAME in Convert
 *  audio's worker. */
export async function toMp3(channels: Float32Array[], gain: number, kbps: number, { stale, progress }: Run): Promise<Blob> {
  const n = channels[0]?.length ?? 0;
  const g = factor(gain);
  const random = noise();
  const worker = startWorker();
  let waiting: { resolve: (data: any) => void; reject: (error: Error) => void } | null = null;
  const reply = () => new Promise<any>((resolve, reject) => (waiting = { resolve, reject }));
  const settle = (fn: (w: NonNullable<typeof waiting>) => void) => {
    const w = waiting;
    waiting = null;
    if (w) fn(w);
  };
  worker.onmessage = (e) => settle((w) => (e.data?.type === 'error' ? w.reject(new Error(e.data.message)) : w.resolve(e.data)));
  worker.onerror = (e) => {
    e.preventDefault();
    settle((w) => w.reject(new Error(e.message || 'The encoder stopped')));
  };
  try {
    let next = reply();
    worker.postMessage({ type: 'start', url: lame(), channels: channels.length, rate: RATE, kbps });
    await next;
    for (let at = 0; at < n; at += SLICE) {
      if (stale()) throw new Stale();
      const end = Math.min(n, at + SLICE);
      const slice = channels.map((ch) => toInt16(ch, at, end, g, random));
      next = reply();
      // Handed over, not copied: the slice is the worker's now.
      worker.postMessage({ type: 'slice', pcm: slice }, slice.map((s) => s.buffer));
      await next;
      progress(end / Math.max(1, n));
    }
    if (stale()) throw new Stale();
    next = reply();
    worker.postMessage({ type: 'end' });
    const done = await next;
    return done.blob as Blob;
  } finally {
    worker.terminate();
  }
}
