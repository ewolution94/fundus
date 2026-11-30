// The browser's side of the Video shelf (F-201, F-202, F-203), on Mediabunny and WebCodecs: a video
// opened and read (its length, size, codecs, frame rate, key frames), a strip of small frames for
// the edges, the encoders this browser has, and a conversion run with progress that stops when the
// tool no longer wants its result. The file is read from where it is (BlobSource): never copied
// whole. A big result is written to the device's own disk (lib/scratch.ts), not held in memory; one
// conversion runs at a time.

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
  StreamTarget,
  WebMOutputFormat,
  canEncodeAudio,
  canEncodeVideo,
  type AudioCodec,
  type ConversionOptions,
  type InputAudioTrack,
  type InputVideoTrack,
  type VideoCodec,
} from 'mediabunny';
import { scratch } from '../../lib/scratch.ts';
import { MIME, containerFor, containerName, keyBefore, planCut, type Container, type CutPlan, type Span } from './trim.ts';

/** Thrown when the options changed under a job, or Cancel was tapped: nobody wants its result. */
export class Stale extends Error {}

/** Why a video can't be worked on, for the words the tool shows. */
export class Problem extends Error {
  /** `tooBig`: more than this browser can hold in memory, with no disk to write to; `noSpace`: the
   *  device's disk is full. */
  code: 'unreadable' | 'noVideo' | 'cantDecode' | 'cantEncode' | 'tooBig' | 'noSpace';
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
  /** This browser can decode the picture (for the strip, a cut between key frames, Shrink and GIF). */
  decodes: boolean;
}

const open = (file: Blob) => new Input({ source: new BlobSource(file), formats: ALL_FORMATS });

/** The most key frames listed: a three-hour film with one a second. */
const MAX_KEYS = 12_000;

/** Opens a video and reads what the tools need from its head and its index (nothing decoded). A
 *  WebM without an index is read through to find its key frames: `stale` stops that (with Stale). */
export async function openVideo(file: File, stale: () => boolean = () => false): Promise<Opened> {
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
      if (stale()) throw new Stale();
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
    throw error instanceof Problem || error instanceof Stale ? error : new Problem('unreadable');
  }
}

export const closeVideo = (o: Opened | null) => o?.input.dispose();

/**
 * One video opened at a time, for a tool's drop well: a newer pick, or `cancel()` (Remove, Cancel),
 * drops what an older one is still reading, so a slow big file can't land over the one chosen after
 * it. `open` gives null for a pick that was overtaken.
 */
export function opener() {
  let latest = 0;
  return {
    async open(file: File): Promise<Opened | null> {
      const me = ++latest;
      try {
        const opened = await openVideo(file, () => me !== latest);
        if (me === latest) return opened;
        closeVideo(opened);
        return null;
      } catch (error) {
        if (me !== latest || error instanceof Stale) return null;
        throw error;
      }
    },
    cancel() {
      latest++;
    },
  };
}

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

/** A result up to this size stays in memory; a bigger one goes to the device's disk where it has one. */
export const DISK_FROM = 64e6;
/** Where there's no disk, the most a result may be: memory holds it twice while it's handed over, and
 *  Safari on a phone closes a page well before 2 GB. */
export const MEMORY_MAX = 600e6;

/** Where a result is written, and the file it becomes. */
export interface Destination {
  output: Output;
  /** On the device's disk: let go of with `drop`. */
  onDisk: boolean;
  /** The file, once the output is finalized. */
  blob(): Promise<Blob>;
  /** Lets go of what was written (a file on the disk is deleted). */
  drop(): Promise<void>;
}

/** A file made, and how to let go of it once it's no longer offered. */
export interface Made {
  blob: Blob;
  drop(): Promise<void>;
}

const noDrop = async () => {};

/**
 * Where a result of about `bytes` goes: in memory when it's small, else a file on the device's
 * disk (an MP4's index then goes at its end, as cameras write it). Without a disk a result past
 * MEMORY_MAX is refused before any work: a Problem('tooBig').
 */
export async function destination(container: Container, bytes: number): Promise<Destination> {
  const type = MIME[container];
  if (bytes > DISK_FROM) {
    const file = await scratch(container === 'webm' ? 'webm' : 'mp4');
    if (file) {
      const format = container === 'webm' ? new WebMOutputFormat() : new Mp4OutputFormat({ fastStart: false });
      return { output: new Output({ format, target: new StreamTarget(file.writable, { chunked: true }) }), onDisk: true, blob: () => file.blob(type), drop: file.drop };
    }
    if (bytes > MEMORY_MAX) throw new Problem('tooBig');
  }
  const target = new BufferTarget();
  const format = container === 'webm' ? new WebMOutputFormat() : new Mp4OutputFormat({ fastStart: 'in-memory' });
  return { output: new Output({ format, target }), onDisk: false, blob: async () => new Blob([target.buffer as ArrayBuffer], { type }), drop: noDrop };
}

/** What a failure means for the person: a full disk or memory that ran out get words of their own. */
function problemOf(error: unknown): unknown {
  if (error instanceof Problem || error instanceof Stale) return error;
  const name = (error as { name?: string })?.name;
  const text = String((error as { message?: string })?.message ?? error);
  if (name === 'QuotaExceededError') return new Problem('noSpace');
  if (error instanceof RangeError || /out of memory|allocation failed|exceeded maximum size/i.test(text)) return new Problem('tooBig');
  return error;
}

/** The last conversion started: the next waits for it, so a cancelled one has let go of its encoder
 *  and its memory first (and never longer than a few seconds, should one hang). */
let previous: Promise<void> = Promise.resolve();

/**
 * Runs a conversion to the end and gives back the file. It stops (with Stale) as soon as the tool
 * no longer wants it, checked on every bit of progress and a few times a second besides; a
 * conversion that would leave out the picture is a Problem. Whatever way it ends short, what it
 * wrote is let go of.
 */
export async function convert(options: Omit<ConversionOptions, 'output'>, dest: Destination, run: Run): Promise<Made> {
  const before = previous;
  let finished!: () => void;
  previous = new Promise((resolve) => (finished = resolve));
  try {
    let wait: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([before, new Promise((resolve) => (wait = setTimeout(resolve, 4000)))]);
    clearTimeout(wait);
    return { blob: await converting(options, dest, run), drop: dest.drop };
  } catch (error) {
    await dest.output.cancel().catch(() => {});
    await dest.drop();
    throw problemOf(error);
  } finally {
    finished();
  }
}

async function converting(options: Omit<ConversionOptions, 'output'>, dest: Destination, run: Run): Promise<Blob> {
  if (run.stale()) throw new Stale();
  const conversion = await Conversion.init({ ...options, output: dest.output, tracks: 'primary', showWarnings: false });
  const lost = conversion.discardedTracks.find((d) => d.track.isVideoTrack());
  if (lost || !conversion.isValid) {
    throw new Problem(lost?.reason === 'undecodable_source_codec' ? 'cantDecode' : lost?.reason === 'no_encodable_target_codec' ? 'cantEncode' : 'unreadable');
  }
  let stopping: Promise<void> | null = null;
  const check = () => {
    if (!stopping && run.stale()) stopping = conversion.cancel().catch(() => {});
  };
  conversion.onProgress = (p) => {
    check();
    run.progress(Math.min(1, Math.max(0, p)));
  };
  const timer = setInterval(check, 150);
  try {
    await conversion.execute();
  } catch (error) {
    if (error instanceof ConversionCanceledError || stopping) {
      // Wound down (encoders closed, the file shut) before the next one starts.
      await stopping;
      throw new Stale();
    }
    throw error;
  } finally {
    clearInterval(timer);
  }
  if (run.stale()) throw new Stale();
  return dest.blob();
}

// ── Trim ────────────────────────────────────────────────────────────────────────────────

/** Packet times in decode order, from the key frame at or before `from` until `after` packets have
 *  come that show from `to` on (a B-frame can come a few packets late). */
async function coded(o: Opened, from: number, to: number, after = 16): Promise<number[]> {
  const sink = new EncodedPacketSink(o.video);
  let packet = (await sink.getKeyPacket(Math.max(0, from), { metadataOnly: true })) ?? (await sink.getFirstPacket({ metadataOnly: true }));
  const out: number[] = [];
  let past = 0;
  while (packet && out.length < 4000) {
    out.push(packet.timestamp);
    if (packet.timestamp >= to && ++past >= after) break;
    packet = await sink.getNextPacket(packet, { metadataOnly: true });
  }
  return out;
}

/**
 * How this part would be saved: copied as it is when its start is on a key frame and no frame is
 * reordered across either edge; otherwise encoded again, with the nearest part that would copy.
 * Reads only the packets' times around the edges (nothing decoded).
 */
export async function planFor(o: Opened, span: Span): Promise<CutPlan> {
  const frame = 1 / Math.max(1, o.fps);
  const reach = Math.max(0.5, frame * 16);
  const next = o.keys.find((k) => k > span.start + 1e-6) ?? span.start;
  try {
    const [start, end] = await Promise.all([
      coded(o, keyBefore(o.keys, span.start), Math.min(next, span.start + 30)),
      coded(o, keyBefore(o.keys, Math.max(0, span.end - reach)), span.end + reach),
    ]);
    return planCut(span, { keys: o.keys, start, end }, o.duration, frame);
  } catch {
    // The index couldn't be read: encode, which is exact whatever the packets are.
    return { span: { ...span }, copies: false, snap: null, moves: { start: false, end: false } };
  }
}

export interface Cut extends Made {
  container: Container;
  /** What the file holds. */
  span: Span;
  /** Encoded again in a WebM this browser can't write: saved as an H.264 MP4. */
  fellBack: boolean;
}

/** About the bitrate the picture had, for an encoded cut. */
const bitrate = (o: Opened) => Math.round(Math.min(40e6, Math.max(400_000, o.videoBps || 2_500_000)));

/** About how big a cut comes out: its share of the file (an encoded one keeps about the bitrate). */
export const cutBytes = (o: Opened, span: Span) => (o.file.size * Math.max(0, span.end - span.start)) / Math.max(0.001, o.duration);

/** The codecs a WebM can hold, in the order an encoded cut tries them. */
const WEBM_VIDEO: VideoCodec[] = ['vp9', 'vp8', 'av1'];

/** How many frames of `video` show at some time in [start, end): what an encoded cut must hold. */
async function framesIn(video: InputVideoTrack, start: number, end: number, keys: number[]): Promise<number> {
  const sink = new EncodedPacketSink(video);
  let packet = (await sink.getKeyPacket(keyBefore(keys, start), { metadataOnly: true })) ?? (await sink.getFirstPacket({ metadataOnly: true }));
  let n = 0;
  // Decode order: a B-frame shown before `end` can come after a packet shown from it on.
  let past = 0;
  while (packet && past < 16) {
    if (packet.timestamp < end - 1e-6 && packet.timestamp + packet.duration > start + 1e-6) n++;
    if (packet.timestamp >= end - 1e-6) past++;
    packet = await sink.getNextPacket(packet, { metadataOnly: true });
  }
  return n;
}

/** The video frames a saved file holds. */
async function framesOf(blob: Blob): Promise<number> {
  const input = open(blob);
  try {
    const video = await input.getPrimaryVideoTrack();
    if (!video) return 0;
    let n = 0;
    for await (const _ of new EncodedPacketSink(video).packets(undefined, undefined, { metadataOnly: true })) n++;
    return n;
  } finally {
    input.dispose();
  }
}

/**
 * The part kept, as a file that starts and ends on the frames chosen. A plan that copies takes the
 * packets as they are (in milliseconds); otherwise the picture is decoded and encoded again from the
 * very frame, at about the bitrate it had. The sound is copied as it is, or left out.
 *
 * An encoder may drop a frame to keep to a low bitrate though WebCodecs says it mustn't (Safari's
 * VP9 does, just after the first key frame): the saved file is counted, and a short one is encoded
 * again with more room, twice at most.
 */
export async function cut(o: Opened, plan: CutPlan, mute: boolean, run: Run): Promise<Cut> {
  const { span } = plan;
  let container = o.container;
  let fellBack = false;
  let video: ConversionOptions['video'];
  if (!plan.copies) {
    const own = o.codec && (container === 'webm' ? WEBM_VIDEO.includes(o.codec) : true) ? [o.codec] : [];
    const wish: VideoCodec[] = container === 'webm' ? [...own, ...WEBM_VIDEO] : [...own, 'avc', 'hevc'];
    let codec = await firstVideoEncoder([...new Set(wish)], o.width, o.height, bitrate(o));
    if (!codec && container === 'webm') {
      codec = await firstVideoEncoder(['avc', 'hevc'], o.width, o.height, bitrate(o));
      if (codec) {
        container = 'mp4';
        fellBack = true;
      }
    }
    if (!codec) throw new Problem('cantEncode');
    video = { codec, quality: new Quality({ bitrate: bitrate(o) }), forceTranscode: true };
  }
  const once = async (video: ConversionOptions['video'], more = 1) => {
    const dest = await destination(container, cutBytes(o, span) * more);
    const input = open(o.file);
    try {
      return await convert({ input, trim: { start: span.start, end: span.end }, video, audio: mute ? { discard: true } : undefined }, dest, run);
    } finally {
      input.dispose();
    }
  };
  let made = await once(video);
  if (video) {
    try {
      const want = await framesIn(o.video, span.start, span.end, o.keys).catch(() => 0);
      const short = async () => want > 0 && (await framesOf(made.blob).catch(() => want)) < want;
      for (const more of [2.5, 6]) {
        if (!(await short())) break;
        if (run.stale()) throw new Stale();
        const again = await once({ ...video, quality: new Quality({ bitrate: Math.min(40e6, Math.round(bitrate(o) * more)) }) }, more);
        await made.drop();
        made = again;
      }
    } catch (error) {
      await made.drop();
      throw error;
    }
  }
  return { ...made, container, span: { ...span }, fellBack };
}

/** A fresh reader of the same file, for a job that runs beside the preview's. */
export const reopen = (o: Opened) => open(o.file);
