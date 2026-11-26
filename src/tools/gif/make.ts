// F-703 Video to GIF in the browser: the stretch's frames drawn at the result's size (cropped to a
// centred square if asked) and written as a GIF (gifenc: a palette of its own for each frame) or as
// a looping MP4 (H.264, no sound). One frame at a time, with a turn for the page between frames, so
// it never freezes; it stops between frames when the result is no longer wanted.

import { BufferTarget, CanvasSink, CanvasSource, Mp4OutputFormat, Output, Quality } from 'mediabunny';
import { GIFEncoder, applyPalette, quantize } from 'gifenc';
import { Problem, Stale, firstVideoEncoder, type Opened } from '../trim/media.ts';
import type { Span } from '../trim/trim.ts';
import { delays, frameTimes, gifFrame, loopBitrate, type Crop, type GifFormat } from './gif.ts';

export interface Settings {
  format: GifFormat;
  fps: number;
  width: number;
  speed: number;
  crop: Crop;
}

export interface Steps {
  stale: () => boolean;
  /** Frames done, of how many, and the bytes written so far. */
  progress: (done: number, of: number, bytes: number) => void;
}

const breathe = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** The stretch's frames, one canvas at a time (the last one again where the video has none). */
async function* frames(o: Opened, span: Span, s: Settings) {
  const size = gifFrame(o.width, o.height, s.width, s.crop);
  const sink = new CanvasSink(o.video, { width: size.width, height: size.height, fit: 'fill', crop: size.crop ?? undefined, poolSize: 2 });
  let last: HTMLCanvasElement | OffscreenCanvas | null = null;
  for await (const frame of sink.canvasesAtTimestamps(frameTimes(span, s.fps, s.speed))) {
    if (frame) last = frame.canvas;
    if (last) yield { canvas: last, ...size };
  }
}

/** A GIF that loops for ever, each frame with its own 256 colours. */
export async function makeGif(o: Opened, span: Span, s: Settings, steps: Steps): Promise<Blob> {
  const n = frameTimes(span, s.fps, s.speed).length;
  const delay = delays(n, s.fps);
  const gif = GIFEncoder();
  let i = 0;
  for await (const { canvas, width, height } of frames(o, span, s)) {
    if (steps.stale()) throw new Stale();
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
    const { data } = ctx.getImageData(0, 0, width, height);
    const palette = quantize(data, 256);
    gif.writeFrame(applyPalette(data, palette), width, height, { palette, delay: delay[Math.min(i, n - 1)] });
    i++;
    steps.progress(i, n, gif.bytesView().length);
    await breathe();
  }
  if (!i) throw new Problem('cantDecode');
  gif.finish();
  return new Blob([gif.bytes() as BlobPart], { type: 'image/gif' });
}

/** A silent MP4 of the same frames, made to loop (as messengers play them). */
export async function makeLoop(o: Opened, span: Span, s: Settings, steps: Steps): Promise<Blob> {
  const size = gifFrame(o.width, o.height, s.width, s.crop);
  const bitrate = loopBitrate(size.width, size.height, s.fps);
  const codec = await firstVideoEncoder(['avc', 'hevc', 'vp9', 'av1'], size.width, size.height, bitrate);
  if (!codec) throw new Problem('cantEncode');
  const n = frameTimes(span, s.fps, s.speed).length;
  const canvas = new OffscreenCanvas(size.width, size.height);
  const ctx = canvas.getContext('2d')!;
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  const source = new CanvasSource(canvas, { codec, quality: new Quality({ bitrate }), keyFrameInterval: 2 });
  output.addVideoTrack(source, { frameRate: s.fps });
  await output.start();
  let i = 0;
  try {
    for await (const frame of frames(o, span, s)) {
      if (steps.stale()) throw new Stale();
      ctx.drawImage(frame.canvas, 0, 0);
      await source.add(i / s.fps, 1 / s.fps);
      i++;
      steps.progress(i, n, Math.round((bitrate * i) / s.fps / 8));
      await breathe();
    }
    if (!i) throw new Problem('cantDecode');
    await output.finalize();
  } catch (error) {
    await output.cancel().catch(() => {});
    throw error;
  }
  return new Blob([output.target.buffer as ArrayBuffer], { type: 'video/mp4' });
}
