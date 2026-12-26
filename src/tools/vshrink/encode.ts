// F-202 Shrink a video in the browser: the video encoded again as an MP4 (H.264 and AAC where the
// browser has them) at the bitrate and size the plan names, and once more a little lower when the
// first comes out over the target (and a little smaller, when the encoder has a floor: Safari's
// ignores a bitrate under about 470 kb/s at 480p, constant or variable).

import { Quality, type AudioCodec, type VideoCodec } from 'mediabunny';
import { convert, destination, firstAudioEncoder, firstVideoEncoder, reopen, type Made, type Opened, type Run } from '../trim/media.ts';
import { RETRY, SOUND_BPS, smaller, type Plan } from './vshrink.ts';

/** What this browser can write, in the order tried: H.264 plays everywhere, the rest is a fallback. */
export const VIDEO_CODECS: VideoCodec[] = ['avc', 'hevc', 'vp9', 'av1'];
export const AUDIO_CODECS: AudioCodec[] = ['aac', 'opus'];

export interface Encoders {
  video: VideoCodec | null;
  audio: AudioCodec | null;
}

/** The encoders this browser has, asked once at a size every phone records. */
export async function encoders(): Promise<Encoders> {
  const [video, audio] = await Promise.all([firstVideoEncoder(VIDEO_CODECS, 1280, 720, 2_000_000), firstAudioEncoder(AUDIO_CODECS, 2, 48_000, SOUND_BPS)]);
  return { video, audio };
}

export interface Shrunk extends Made {
  /** The picture's bitrate it was made at (lower on the second try). */
  video: number;
  /** Its size (smaller on a second try when the encoder wouldn't go lower). */
  width: number;
  height: number;
  tries: number;
}

/** One pass: the picture at `plan`'s size and `bitrate`, the sound as AAC (or left out); about
 *  `bytes` big (on the device's disk when that's a lot). */
async function pass(o: Opened, plan: Plan, bitrate: number, codecs: Encoders, sound: boolean, rate: number | null, bytes: number, run: Run): Promise<Made> {
  const dest = await destination('mp4', bytes);
  const input = reopen(o);
  try {
    return await convert(
      {
        input,
        video: { codec: codecs.video!, quality: new Quality({ bitrate }), width: plan.width, height: plan.height, fit: 'fill', forceTranscode: true, ...(rate ? { frameRate: rate } : {}) },
        audio: sound && codecs.audio ? { codec: codecs.audio, quality: new Quality({ bitrate: SOUND_BPS }), forceTranscode: true } : { discard: true },
      },
      dest,
      run,
    );
  } finally {
    input.dispose();
  }
}

/**
 * The video under `target` bytes if it can be: one pass at the plan's bitrate and, when that comes
 * out over, one more about 12 % lower. `progress` runs 0–1 over the first pass and again over the
 * second (`attempt` says which). `rate`: the frames a second it's brought down to, or null.
 */
export async function shrinkVideo(o: Opened, plan: Plan, target: number, codecs: Encoders, sound: boolean, rate: number | null, run: Run & { attempt: (n: number) => void }): Promise<Shrunk> {
  run.attempt(1);
  // About the target, and never more than the original (a result that big isn't kept anyway).
  const bytes = Math.min(o.file.size, target * 1.2);
  const first = await pass(o, plan, plan.video, codecs, sound, rate, bytes, run);
  const blob = first.blob;
  if (blob.size <= target) return { ...first, video: plan.video, width: plan.width, height: plan.height, tries: 1 };
  // Over: lower by what it's over and a little more, at least the usual step.
  const video = Math.round(plan.video * Math.min(RETRY, (target / blob.size) * 0.97));
  // An encoder that stays well above the bitrate asked for (Safari's has a floor for each size:
  // about 470 kb/s at 854 × 480, whatever is asked) only gets smaller with fewer pixels.
  const got = ((blob.size - (sound ? (plan.audio * o.duration) / 8 : 0)) * 8) / o.duration;
  const next = got > plan.video * 1.1 ? { ...plan, ...smaller(plan.width, plan.height, target / blob.size) } : plan;
  run.attempt(2);
  run.progress(0);
  let second: Made;
  try {
    second = await pass(o, next, video, codecs, sound, rate, bytes, run);
  } catch (error) {
    await first.drop();
    throw error;
  }
  // The smaller of the two is kept; the other is let go of.
  if (second.blob.size < blob.size) {
    await first.drop();
    return { ...second, video, width: next.width, height: next.height, tries: 2 };
  }
  await second.drop();
  return { ...first, video: plan.video, width: plan.width, height: plan.height, tries: 2 };
}
