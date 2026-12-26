// F-204 Slow motion in the browser, on Mediabunny and WebCodecs: each frame's time is moved
// (slow.ts's retimer), so it shows for longer and none is invented; the sound is read between its own
// frames to match (slow.ts's slower), which is a tape played slower: deeper, and as long as the
// picture. Both are encoded again (frames can't be moved in place), in the container the video came
// in: an MP4 stays an MP4, a WebM a WebM where this browser can write one.

import { AudioSample, Quality, type AudioCodec, type ConversionOptions, type VideoCodec, type VideoSample } from 'mediabunny';
import { Problem, convert, destination, firstAudioEncoder, firstVideoEncoder, reopen, type Made, type Opened, type Run } from '../trim/media.ts';
import type { Container } from '../trim/trim.ts';
import { SOUND_BPS, retimer, slower, type Plan } from './slow.ts';

/** What each container can hold, in the order tried: the video's own codec goes first. */
const WEBM_VIDEO: VideoCodec[] = ['vp9', 'vp8', 'av1'];
const MP4_VIDEO: VideoCodec[] = ['avc', 'hevc'];
const WEBM_AUDIO: AudioCodec[] = ['opus', 'vorbis'];
const MP4_AUDIO: AudioCodec[] = ['aac', 'opus'];

/** The bitrate the encoders are asked about: a middling one, so a yes means a yes for the job. */
const PROBE_BPS = 2_000_000;

/** How the result is written, settled once when a video comes in. */
export interface Target {
  container: Container;
  /** The picture's codec; null where this browser can't encode video at all. */
  video: VideoCodec | null;
  /** The sound's; null where there's none to be had. */
  audio: AudioCodec | null;
  /** A WebM this browser can't write: the result is an MP4 instead. */
  fellBack: boolean;
}

/** What this browser can write for that video, asked once. */
export async function targetFor(o: Opened): Promise<Target> {
  const list = o.container === 'webm' ? WEBM_VIDEO : MP4_VIDEO;
  const own = o.codec && list.includes(o.codec) ? [o.codec] : [];
  let container = o.container;
  let fellBack = false;
  let video = await firstVideoEncoder([...new Set([...own, ...list])], o.width, o.height, PROBE_BPS);
  if (!video && container === 'webm') {
    video = await firstVideoEncoder(MP4_VIDEO, o.width, o.height, PROBE_BPS);
    if (video) {
      container = 'mp4';
      fellBack = true;
    }
  }
  const audio = o.audio ? await firstAudioEncoder(container === 'webm' ? WEBM_AUDIO : MP4_AUDIO, Math.max(1, o.channels), 48_000, SOUND_BPS) : null;
  return { container, video, audio, fellBack };
}

export interface Slow extends Made {
  container: Container;
  codec: VideoCodec;
}

/** Every frame at its new time; the few a screen couldn't show go. */
function retime(plan: Plan) {
  const move = retimer(plan);
  return (sample: VideoSample) => {
    const next = move(sample.timestamp, sample.duration);
    if (!next) return null;
    sample.setDuration(next.length);
    sample.setTimestamp(next.t);
    return sample;
  };
}

/** The sound read between its own frames, chunk by chunk, as the picture is re-timed. */
function slowSound(plan: Plan) {
  const s = slower(plan.k, plan.span);
  return (sample: AudioSample) => {
    const channels = sample.numberOfChannels;
    const frames = sample.numberOfFrames;
    const planes: Float32Array[] = [];
    for (let c = 0; c < channels; c++) {
      const plane = new Float32Array(frames);
      sample.copyTo(plane, { planeIndex: c, format: 'f32-planar' });
      planes.push(plane);
    }
    // Mediabunny closes the sample it handed over, and the one given back.
    const piece = s.push(planes, sample.sampleRate, sample.timestamp);
    if (!piece) return null;
    return new AudioSample({ data: piece.data, format: 'f32-planar', numberOfChannels: channels, sampleRate: sample.sampleRate, timestamp: piece.timestamp });
  };
}

/**
 * The video in slow motion. `progress` runs 0–1 over the one pass; Stale ends it as soon as the tool
 * no longer wants the result. Without an audio encoder it comes out silent (the tool says so).
 */
export async function slowDown(o: Opened, target: Target, plan: Plan, mute: boolean, run: Run): Promise<Slow> {
  if (!target.video) throw new Problem('cantEncode');
  const video: ConversionOptions['video'] = {
    codec: target.video,
    quality: new Quality({ bitrate: plan.bps }),
    forceTranscode: true,
    process: retime(plan),
  };
  const audio: ConversionOptions['audio'] =
    mute || !o.audio || !target.audio
      ? { discard: true }
      : {
          codec: target.audio,
          quality: new Quality({ bitrate: SOUND_BPS }),
          forceTranscode: true,
          // Opus is written at 48 kHz: Mediabunny resamples before a frame is read here.
          ...(target.audio === 'opus' ? { sampleRate: 48_000 } : {}),
          process: slowSound(plan),
        };
  const dest = await destination(target.container, Math.round(plan.bytes * 1.3));
  const input = reopen(o);
  try {
    const made = await convert({ input, video, audio }, dest, run);
    return { ...made, container: target.container, codec: target.video };
  } finally {
    input.dispose();
  }
}
