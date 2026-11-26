// The browser's side of the Video shelf (F-701, F-702, F-703), on Mediabunny and WebCodecs: a video
// opened and read (its length, size, codecs, frame rate, key frames), a strip of small frames for
// the edges, the encoders this browser has, and a conversion run with progress that stops when the
// tool no longer wants its result. The file is read from where it is (BlobSource): never copied
// whole, never stored.

import {
  ALL_FORMATS,
  BlobSource,
  BufferTarget,
  CanvasSink,
  Conversion,
  ConversionCanceledError,
  EncodedPacketSink,
  Input,
  Mp4OutputFormat,
  Output,
  Quality,
  WebMOutputFormat,
  canEncodeAudio,
  canEncodeVideo,
  type AudioCodec,
  type ConversionOptions,
  type InputAudioTrack,
  type InputVideoTrack,
  type VideoCodec,
} from 'mediabunny';
import { MIME, containerFor, containerName, realSpan, type Container, type Mode, type Span } from './trim.ts';

/** Thrown when the options changed under a job, or Cancel was tapped: nobody wants its result. */
export class Stale extends Error {}

/** Why a video can't be worked on, for the words the tool shows. */
export class Problem extends Error {
  code: 'unreadable' | 'noVideo' | 'cantDecode' | 'cantEncode';
  constructor(code: Problem['code']) {
    super(code);
    this.code = code;
  }
}

/** A video, opened: what the tools show and work from. */
export interface Opened {
  file: File;
  input: Input;
  video: InputVideoTrack;
  audio: InputAudioTrack | null;
  /** Seconds, from 0. */
  duration: number;
  /** As it's shown, turned already. */
  width: number;
  height: number;
  codec: VideoCodec | null;
  audioCodec: AudioCodec | null;
  channels: number;
  /** "MP4", "MOV", "WebM". */
  format: string;
  container: Container;
  /** Frames a second (the best guess; 30 when it can't tell). */
  fps: number;
  /** The key frames' times, in order. */
  keys: number[];
  /** The picture's bits a second. */
  videoBps: number;
  /** This browser can decode the picture (for the strip, Exact, Shrink and GIF). */
  decodes: boolean;
}

const open = (file: Blob) => new Input({ source: new BlobSource(file), formats: ALL_FORMATS });

/** The most key frames listed: a three-hour film with one a second. */
const MAX_KEYS = 12_000;

/** Opens a video and reads what the tools need from its head and its index (nothing decoded). */
export async function openVideo(file: File): Promise<Opened> {
  const input = open(file);
  try {
    if (!(await input.canRead())) throw new Problem('unreadable');
    const video = await input.getPrimaryVideoTrack();
    if (!video) throw new Problem('noVideo');
    const audio = await input.getPrimaryAudioTrack();
    const tracks = audio ? [video, audio] : [video];
    const duration = await input.computeDuration(tracks);
    const format = await input.getFormat();
    const sink = new EncodedPacketSink(video);
    const keys: number[] = [];
    let key = await sink.getFirstKeyPacket({ metadataOnly: true });
    while (key && keys.length < MAX_KEYS) {
      keys.push(Math.max(0, key.timestamp));
      key = await sink.getNextKeyPacket(key, { metadataOnly: true });
    }
    const [stats, rate, decodes] = await Promise.all([
      video.computePacketStats(400).catch(() => null),
      video.computeFrameRateMetrics().catch(() => null),
      video.canDecode().catch(() => false),
    ]);
    return {
      file,
      input,
      video,
      audio,
      duration,
      width: await video.getDisplayWidth(),
      height: await video.getDisplayHeight(),
      codec: await video.getCodec(),
      audioCodec: audio ? await audio.getCodec() : null,
      channels: audio ? await audio.getNumberOfChannels() : 0,
      format: containerName(format.name, file.name),
      container: containerFor(format.name, file.name),
      fps: rate?.bestGuessFrameRate && Number.isFinite(rate.bestGuessFrameRate) ? rate.bestGuessFrameRate : 30,
      keys: keys.length ? keys : [0],
      videoBps: stats?.averageBitrate ?? 0,
      decodes,
    };
  } catch (error) {
    input.dispose();
    throw error instanceof Problem ? error : new Problem('unreadable');
  }
}

export const closeVideo = (o: Opened | null) => o?.input.dispose();

/**
 * Small frames for the strip under the preview, `count` of them evenly over the video, each `height`
 * pixels high. Gives back what it managed (none when this browser can't decode the picture);
 * `stale` stops it between frames.
 */
export async function thumbnails(o: Opened, count: number, height: number, stale: () => boolean): Promise<HTMLCanvasElement[]> {
  if (!o.decodes) return [];
  // The width follows from the height, after the turn: an upright phone video's tiles are upright.
  const sink = new CanvasSink(o.video, { height, poolSize: 0 });
  const times = Array.from({ length: count }, (_, i) => ((i + 0.5) * o.duration) / count);
  const out: HTMLCanvasElement[] = [];
  try {
    for await (const frame of sink.canvasesAtTimestamps(times)) {
      if (stale()) break;
      if (frame) out.push(frame.canvas as HTMLCanvasElement);
      else if (out.length) out.push(out[out.length - 1]);
    }
  } catch {
    // A frame the decoder choked on: the strip shows what it has.
  }
  return out;
}

// ── Encoders ────────────────────────────────────────────────────────────────────────────

/** The first of `codecs` this browser can encode at this size and bitrate, or null. */
export async function firstVideoEncoder(codecs: VideoCodec[], width: number, height: number, bitrate: number): Promise<VideoCodec | null> {
  for (const codec of codecs) {
    try {
      if (await canEncodeVideo(codec, { width, height, bitrate })) return codec;
    } catch {
      // This codec isn't there.
    }
  }
  return null;
}

export async function firstAudioEncoder(codecs: AudioCodec[], channels: number, sampleRate: number, bitrate: number): Promise<AudioCodec | null> {
  for (const codec of codecs) {
    try {
      if (await canEncodeAudio(codec, { numberOfChannels: channels, sampleRate, bitrate })) return codec;
    } catch {
      // This codec isn't there.
    }
  }
  return null;
}

// ── Running a conversion ────────────────────────────────────────────────────────────────

export interface Run {
  stale: () => boolean;
  /** 0–1. */
  progress: (done: number) => void;
}

/** A target in memory and the file around it. */
export const mp4Out = () => new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
export const webmOut = () => new Output({ format: new WebMOutputFormat(), target: new BufferTarget() });

/**
 * Runs a conversion to the end and gives back the file. It stops (with Stale) as soon as the tool
 * no longer wants it, checked on every bit of progress and a few times a second besides; a
 * conversion that would leave out the picture is a Problem.
 */
export async function convert(options: Omit<ConversionOptions, 'output'>, output: Output<any, BufferTarget>, type: string, run: Run): Promise<Blob> {
  if (run.stale()) throw new Stale();
  const conversion = await Conversion.init({ ...options, output, tracks: 'primary', showWarnings: false });
  const lost = conversion.discardedTracks.find((d) => d.track.isVideoTrack());
  if (lost || !conversion.isValid) {
    throw new Problem(lost?.reason === 'undecodable_source_codec' ? 'cantDecode' : lost?.reason === 'no_encodable_target_codec' ? 'cantEncode' : 'unreadable');
  }
  let stopping = false;
  const check = () => {
    if (!stopping && run.stale()) {
      stopping = true;
      void conversion.cancel();
    }
  };
  conversion.onProgress = (p) => {
    check();
    run.progress(Math.min(1, Math.max(0, p)));
  };
  const timer = setInterval(check, 200);
  try {
    await conversion.execute();
  } catch (error) {
    if (error instanceof ConversionCanceledError || stopping) throw new Stale();
    throw error;
  } finally {
    clearInterval(timer);
  }
  if (run.stale()) throw new Stale();
  return new Blob([output.target.buffer as ArrayBuffer], { type });
}

// ── Trim ────────────────────────────────────────────────────────────────────────────────

export interface Cut {
  blob: Blob;
  container: Container;
  /** What the file holds (a fast cut starts on the key frame before). */
  span: Span;
  /** Exact in a WebM this browser can't write: saved as an H.264 MP4. */
  fellBack: boolean;
}

/** The codecs a WebM can hold, in the order Exact tries them. */
const WEBM_VIDEO: VideoCodec[] = ['vp9', 'vp8', 'av1'];

/**
 * The part kept, as a file. Fast copies the frames from the key frame before the start (in
 * milliseconds); Exact decodes and encodes the picture again, from the very frame, at about the
 * bitrate it had. The sound is copied as it is, or left out.
 */
export async function cut(o: Opened, span: Span, mode: Mode, mute: boolean, run: Run): Promise<Cut> {
  const real = realSpan(span, o.keys, mode);
  let container = o.container;
  let fellBack = false;
  let video: ConversionOptions['video'];
  if (mode === 'exact') {
    const bitrate = Math.round(Math.min(40e6, Math.max(400_000, o.videoBps || 2_500_000)));
    const own = o.codec && (container === 'webm' ? WEBM_VIDEO.includes(o.codec) : true) ? [o.codec] : [];
    const wish: VideoCodec[] = container === 'webm' ? [...own, ...WEBM_VIDEO] : [...own, 'avc', 'hevc'];
    let codec = await firstVideoEncoder([...new Set(wish)], o.width, o.height, bitrate);
    if (!codec && container === 'webm') {
      codec = await firstVideoEncoder(['avc', 'hevc'], o.width, o.height, bitrate);
      if (codec) {
        container = 'mp4';
        fellBack = true;
      }
    }
    if (!codec) throw new Problem('cantEncode');
    video = { codec, quality: new Quality({ bitrate }), forceTranscode: true };
  }
  const input = open(o.file);
  try {
    const blob = await convert(
      { input, trim: { start: real.start, end: real.end }, video, audio: mute ? { discard: true } : undefined },
      container === 'webm' ? webmOut() : mp4Out(),
      MIME[container],
      run,
    );
    return { blob, container, span: real, fellBack };
  } finally {
    input.dispose();
  }
}

/** A fresh reader of the same file, for a job that runs beside the preview's. */
export const reopen = (o: Opened) => open(o.file);
