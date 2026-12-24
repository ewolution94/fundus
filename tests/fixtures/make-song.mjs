// Sample songs for F-308 Trim a song and F-309 Song to video: a kick on every beat at 125 BPM, a
// louder one with a bass note on each bar's first, a hat between, 20 s: ten bars, the first kick a
// quarter of a second in. song.mp3 carries a title, an artist and a cover; bare.wav has nothing.
//
//   node tests/fixtures/make.mjs --only song

import { rm, writeFile } from 'node:fs/promises';

const RATE = 44100;
export const SONG = { bpm: 125, offset: 0.25, seconds: 20 };

function kicks() {
  const n = SONG.seconds * RATE;
  const x = new Float32Array(n);
  const beat = 60 / SONG.bpm;
  let seed = 7;
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  const add = (at, seconds, f) => {
    const from = Math.round(at * RATE);
    for (let i = 0; i < seconds * RATE && from + i < n; i++) x[from + i] += f(i / RATE);
  };
  for (let k = 0; SONG.offset + k * beat < SONG.seconds; k++) {
    const at = SONG.offset + k * beat;
    const one = k % 4 === 0;
    add(at, 0.18, (t) => (one ? 0.6 : 0.42) * Math.exp(-t * 22) * Math.sin(2 * Math.PI * (48 * t + 6 * (1 - Math.exp(-t * 40)))));
    if (one) add(at, 0.42, (t) => 0.22 * Math.exp(-t * 5) * Math.sin(2 * Math.PI * 82 * t));
    add(at + beat / 2, 0.05, (t) => 0.12 * Math.exp(-t * 90) * noise());
  }
  const wav = Buffer.alloc(44 + n * 4);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + n * 4, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(RATE, 24);
  wav.writeUInt32LE(RATE * 4, 28);
  wav.writeUInt16LE(4, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    const v = Math.round(Math.max(-1, Math.min(1, x[i])) * 32767);
    wav.writeInt16LE(v, 44 + i * 4);
    wav.writeInt16LE(v, 46 + i * 4);
  }
  return wav;
}

export default async function song({ p, ffmpeg }) {
  await writeFile(p('bare.wav'), kicks());
  // The cover: red over blue, so what the video shows can be told by its colours.
  ffmpeg('-f', 'lavfi', '-i', 'color=0xd03030:s=600x300', '-f', 'lavfi', '-i', 'color=0x3050c0:s=600x300', '-filter_complex', 'vstack', '-frames:v', '1', p('cover.png'));
  ffmpeg('-i', p('bare.wav'), '-i', p('cover.png'), '-map', '0', '-map', '1', '-c:a', 'libmp3lame', '-b:a', '192k', '-c:v', 'copy', '-id3v2_version', '3', '-metadata', 'title=Morning Bars', '-metadata', 'artist=The Fixtures', '-disposition:v', 'attached_pic', p('song.mp3'));
  await rm(p('cover.png'), { force: true }).catch(() => {});
  ffmpeg('-f', 'lavfi', '-i', 'color=0x30a050:s=800x600', '-frames:v', '1', p('green.png'));
}
