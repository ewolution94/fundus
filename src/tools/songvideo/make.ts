// Song to video's file: every frame drawn (scene.ts) and encoded with the part of the song kept, on
// the Video shelf's writer (Mediabunny and WebCodecs): H.264 and AAC in an MP4 where the browser has
// them. A long one goes to the device's disk, as a long cut does.

import { AudioBufferSource, CanvasSource, Quality, type AudioCodec, type VideoCodec } from 'mediabunny';
import { Problem, Stale, destination, firstAudioEncoder, firstVideoEncoder, type Made, type Run } from '../trim/media.ts';
import { AUDIO_CODECS, VIDEO_CODECS } from '../vshrink/encode.ts';
import { RATE, outChannels } from '../audio/audio.ts';
import { channelsOf } from '../audio/media.ts';
import { samplesOf, type Fades, type Span } from '../songcut/songcut.ts';
import { drawScene, loadFace, type Scene } from './scene.ts';
import { SOUND_BPS, fpsOf, frameCount, videoBps, videoBytes } from './songvideo.ts';

export interface Order {
  scene: Scene;
  buffer: AudioBuffer;
  span: Span;
  fades: Fades;
  width: number;
  height: number;
  /** Something on it moves: 30 frames a second, else 10. */
  moves: boolean;
}

export interface Video extends Made {
  video: VideoCodec;
  audio: AudioCodec;
}

/** Sound goes in a second at a time, just ahead of the picture. */
const CHUNK = RATE;

export async function makeVideo({ scene, buffer, span, fades, width, height, moves }: Order, run: Run): Promise<Video> {
  const bps = videoBps(width, height, moves);
  const fps = fpsOf(moves);
  // More than two channels are mixed down by the encoder's own step.
  const channels = outChannels(buffer.numberOfChannels);
  const [video, audio] = await Promise.all([firstVideoEncoder(VIDEO_CODECS, width, height, bps), firstAudioEncoder(AUDIO_CODECS, channels, 48_000, SOUND_BPS), loadFace()]);
  if (!video || !audio) throw new Problem('cantEncode');
  const samples = samplesOf(channelsOf(buffer), span, fades, RATE);
  const total = samples[0].length;
  const seconds = total / RATE;
  const frames = frameCount(seconds, fps);
  const dest = await destination('mp4', videoBytes(seconds, bps));
  const { output } = dest;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Problem('cantEncode');
    const picture = new CanvasSource(canvas, { codec: video, quality: new Quality({ bitrate: bps }), keyFrameInterval: moves ? 2 : 5 });
    // 48 kHz: what video players and Opus expect.
    const sound = new AudioBufferSource({ codec: audio, quality: new Quality({ bitrate: SOUND_BPS }), transform: { sampleRate: 48_000, numberOfChannels: channels } });
    output.addVideoTrack(picture, { frameRate: fps });
    output.addAudioTrack(sound);
    if (scene.title || scene.artist) output.setMetadataTags({ title: scene.title || undefined, artist: scene.artist || undefined });
    await output.start();
    let sent = 0;
    let breath = performance.now();
    for (let i = 0; i < frames; i++) {
      if (run.stale()) throw new Stale();
      const t = i / fps;
      while (sent < total && sent / RATE <= t + 0.5) {
        const n = Math.min(CHUNK, total - sent);
        const chunk = new AudioBuffer({ length: n, numberOfChannels: samples.length, sampleRate: RATE });
        samples.forEach((s, c) => chunk.copyToChannel(s.subarray(sent, sent + n) as Float32Array<ArrayBuffer>, c));
        await sound.add(chunk);
        sent += n;
      }
      if (moves || i === 0) drawScene(ctx, width, height, scene, t);
      // The last frame ends with the sound.
      await picture.add(t, Math.max(0.001, Math.min(1 / fps, seconds - t)));
      if (performance.now() - breath > 40) {
        run.progress(i / frames);
        await new Promise((resolve) => setTimeout(resolve, 0));
        breath = performance.now();
      }
    }
    if (run.stale()) throw new Stale();
    await output.finalize();
    run.progress(1);
    return { blob: await dest.blob(), drop: dest.drop, video, audio };
  } catch (error) {
    await output.cancel().catch(() => {});
    await dest.drop();
    if ((error as { name?: string })?.name === 'QuotaExceededError') throw new Problem('noSpace');
    if (error instanceof RangeError) throw new Problem('tooBig');
    throw error;
  }
}
