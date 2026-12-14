// F-204 Change the frame rate in the browser, on Mediabunny and WebCodecs. Two ways, as the tool
// offers them:
// - Keeping the length, Mediabunny lines the frames up on the new rate's grid and the ones that
//   fall in the same slot go; the sound is copied as it is, so it stays in sync by itself.
// - Keeping every frame, each frame's time is multiplied here instead (`process`), so none is lost
//   and the clip runs slower or faster; the sound is read between its own frames to match
//   (fps.ts's stretcher), which is a tape played slower: deeper, and as long as the picture.
// The picture is encoded again either way — frames can't be dropped or re-timed in place — in the
// container it came in (an MP4 stays an MP4, a WebM a WebM where this browser can write one), at
// the bitrate the plan names.

import { AudioSample, Quality, type AudioCodec, type ConversionOptions, type VideoCodec, type VideoSample } from 'mediabunny';
import { Problem, convert, destination, firstAudioEncoder, firstVideoEncoder, reopen, type Made, type Opened, type Run } from '../trim/media.ts';
import type { Container } from '../trim/trim.ts';
import { SOUND_BPS, stretcher, type Plan } from './fps.ts';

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
  /** The sound's, for the change that has to encode it again; null where there's none to be had. */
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

export interface Reframed extends Made {
  container: Container;
  codec: VideoCodec;
  /** The sound had to be encoded again and this browser can't: saved without it. */
  lostSound: boolean;
}

/** Every frame's time `stretch` times what it was: the frames stay, the clip slows down (or hurries). */
const retime = (stretch: number, from: number) => (sample: VideoSample) => {
  sample.setDuration((sample.duration || 1 / Math.max(1, from)) * stretch);
  sample.setTimestamp(sample.timestamp * stretch);
  return sample;
};

/** The sound read between its own frames, chunk by chunk, as the picture is re-timed. */
function stretchSound(stretch: number) {
  const s = stretcher(stretch);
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
 * The video at its new rate. `progress` runs 0–1 over the one pass; Stale ends it as soon as the
 * tool no longer wants the result.
 */
export async function reframe(o: Opened, target: Target, plan: Plan, mute: boolean, run: Run): Promise<Reframed> {
  if (!target.video) throw new Problem('cantEncode');
  const keepsLength = plan.mode === 'length';
  const wantsSound = !mute && !!o.audio;
  // Keeping every frame, the sound has to be stretched with the picture, so it's encoded again.
  const lostSound = wantsSound && !keepsLength && !target.audio;
  const video: ConversionOptions['video'] = {
    codec: target.video,
    quality: new Quality({ bitrate: plan.bps }),
    forceTranscode: true,
    ...(keepsLength ? { frameRate: plan.to } : { process: retime(plan.stretch, plan.from) }),
  };
  let audio: ConversionOptions['audio'];
  if (!wantsSound || lostSound) audio = { discard: true };
  else if (keepsLength) audio = undefined; // Copied as it is: in sync, and nothing lost.
  else
    audio = {
      codec: target.audio!,
      quality: new Quality({ bitrate: SOUND_BPS }),
      forceTranscode: true,
      // Opus is written at 48 kHz: Mediabunny resamples before the stretcher sees a frame.
      ...(target.audio === 'opus' ? { sampleRate: 48_000 } : {}),
      process: stretchSound(plan.stretch),
    };
  const dest = await destination(target.container, Math.round(plan.bytes * 1.3));
  const input = reopen(o);
  try {
    const made = await convert({ input, video, audio }, dest, run);
    return { ...made, container: target.container, codec: target.video, lostSound };
  } finally {
    input.dispose();
  }
}
