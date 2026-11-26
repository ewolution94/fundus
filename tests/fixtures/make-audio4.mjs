// Round 4's audio samples (Loudness): EBU Tech 3341's reference tones as files, so the e2e can check
// the readings against the standard's answers, written by ffmpeg at 48 kHz in 24 bits.
//
//   audio4-sine-23.wav   stereo 1 kHz at −23 dBFS per channel, 20 s: −23.0 LUFS, 0 LU, −23.0 dBTP
//   audio4-steps.wav     stereo 1 kHz, 20 s at −20 dBFS then 20 s at −30 dBFS (Tech 3342 case 1: 10 LU)
//   audio4-peaky.wav     stereo 1 kHz at −30 dBFS with a 20 ms burst at −2 dBFS: normalising it to
//                        −14 stops at the −1 dBTP ceiling, far short
//   audio4-5ch.wav       5.0, Tech 3341 case 6 (L R −28, C −24, Ls Rs −30 dBFS): −23.0 LUFS
//   audio4-blip.wav      0.2 s: too short to measure
//   audio4-song.m4a      AAC, the steps again (a lossy file to read)

const amp = (dbfs) => (10 ** (dbfs / 20)).toFixed(9);

export default async function make({ p, ffmpeg }) {
  const sine = (dbfs) => `${amp(dbfs)}*sin(2*PI*1000*t)`;
  const wav = ['-ar', '48000', '-c:a', 'pcm_s24le'];
  ffmpeg('-f', 'lavfi', '-i', `aevalsrc=${sine(-23)}|${sine(-23)}:s=48000:d=20`, ...wav, p('audio4-sine-23.wav'));
  const steps = `if(lt(t\\,20)\\,${amp(-20)}\\,${amp(-30)})*sin(2*PI*1000*t)`;
  ffmpeg('-f', 'lavfi', '-i', `aevalsrc=${steps}|${steps}:s=48000:d=40`, ...wav, p('audio4-steps.wav'));
  const peaky = `if(between(t\\,6\\,6.02)\\,${amp(-2)}\\,${amp(-30)})*sin(2*PI*1000*t)`;
  ffmpeg('-f', 'lavfi', '-i', `aevalsrc=${peaky}|${peaky}:s=48000:d=12`, ...wav, p('audio4-peaky.wav'));
  ffmpeg('-f', 'lavfi', '-i', `aevalsrc=${sine(-28)}|${sine(-28)}|${sine(-24)}|${sine(-30)}|${sine(-30)}:s=48000:d=20:channel_layout=5.0`, ...wav, p('audio4-5ch.wav'));
  ffmpeg('-f', 'lavfi', '-i', `aevalsrc=${sine(-12)}|${sine(-12)}:s=48000:d=0.2`, ...wav, p('audio4-blip.wav'));
  ffmpeg('-i', p('audio4-steps.wav'), '-c:a', 'aac', '-b:a', '160k', p('audio4-song.m4a'));
}
