// F-304 Loudness with EBU Tech 3341's tones as files (tests/fixtures/make-audio4.mjs): the readings
// against the standard's answers, every saved file read back and measured again (a WAV's head and
// samples here, with the same meter; an MP3's frames, and its sound decoded and measured in the page),
// the ceiling that stops the gain, a video's sound, 5.0, several files as a table, a target of your
// own, the home's suggestion, a phone.

import { loudnessOf } from '../../src/tools/loudness/loudness.ts';
import { longNamed, phoneTests } from './preview.mjs';

const ascii = (b, at, n) => String.fromCharCode(...b.subarray(at, at + n));
const near = (assert, value, expected, tolerance, what) => assert.ok(Math.abs(value - expected) <= tolerance, `${what}: ${value}, expected ${expected} ± ${tolerance}`);

/** A WAV's format, its chunks found by name, and its samples as floats per channel. */
function readWav(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out = { riff: ascii(bytes, 0, 4), wave: ascii(bytes, 8, 4), riffSize: v.getUint32(4, true) };
  let at = 12;
  while (at + 8 <= bytes.length) {
    const id = ascii(bytes, at, 4);
    const size = v.getUint32(at + 4, true);
    if (id === 'fmt ') {
      out.tag = v.getUint16(at + 8, true);
      out.channels = v.getUint16(at + 10, true);
      out.rate = v.getUint32(at + 12, true);
      out.align = v.getUint16(at + 20, true);
      out.bits = v.getUint16(at + 22, true);
      if (out.tag === 0xfffe) out.mask = v.getUint32(at + 28, true);
    } else if (id === 'data') {
      out.dataAt = at + 8;
      out.dataBytes = size;
      break;
    }
    at += 8 + size + (size % 2);
  }
  const frames = out.dataBytes / out.align;
  const width = out.bits / 8;
  out.samples = Array.from({ length: out.channels }, () => new Float32Array(frames));
  for (let i = 0; i < frames; i++)
    for (let c = 0; c < out.channels; c++) {
      const p = out.dataAt + (i * out.channels + c) * width;
      out.samples[c][i] = width === 2 ? v.getInt16(p, true) / 32768 : (((bytes[p] | (bytes[p + 1] << 8) | (bytes[p + 2] << 16)) << 8) >> 8) / 8388608;
    }
  out.seconds = frames / out.rate;
  return out;
}

/** An MP3's frames: what the first says, how many, so how long. */
function mp3(bytes) {
  let i = 0;
  if (ascii(bytes, 0, 3) === 'ID3') i = 10 + ((bytes[6] << 21) | (bytes[7] << 14) | (bytes[8] << 7) | bytes[9]);
  const RATES = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
  const HZ = [44100, 48000, 32000];
  let first = null;
  let frames = 0;
  while (i + 4 <= bytes.length) {
    if (bytes[i] !== 0xff || (bytes[i + 1] & 0xe0) !== 0xe0) break;
    const kbps = RATES[bytes[i + 2] >> 4];
    const rate = HZ[(bytes[i + 2] >> 2) & 3];
    const padding = (bytes[i + 2] >> 1) & 1;
    first ??= { mpeg1: ((bytes[i + 1] >> 3) & 3) === 3, layer3: ((bytes[i + 1] >> 1) & 3) === 1, kbps, rate, channels: bytes[i + 3] >> 6 === 3 ? 1 : 2 };
    frames++;
    i += Math.floor((144 * kbps * 1000) / rate) + padding;
  }
  return { ...first, frames, seconds: (frames * 1152) / (first?.rate ?? 48000), end: i };
}

/** The page decodes the saved MP3 (Node has no MP3 decoder); its samples are measured here with the
 *  tool's own meter, so the test runs on the production build too. */
const measureInPage = async (page, bytes) => {
  const r = await page.evaluate(async (b64in) => {
    const b64 = (f) => {
      const u = new Uint8Array(f.buffer, f.byteOffset, f.byteLength);
      let s = '';
      for (let k = 0; k < u.length; k += 0x8000) s += String.fromCharCode.apply(null, u.subarray(k, k + 0x8000));
      return btoa(s);
    };
    const data = Uint8Array.from(atob(b64in), (c) => c.charCodeAt(0));
    const buffer = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(data.buffer);
    return { seconds: buffer.duration, channels: Array.from({ length: buffer.numberOfChannels }, (_, i) => b64(buffer.getChannelData(i))) };
  }, Buffer.from(bytes).toString('base64'));
  const l = loudnessOf(r.channels.map((c) => new Float32Array(new Uint8Array(Buffer.from(c, 'base64')).buffer)));
  return { integrated: l.integrated, truePeak: l.truePeak, seconds: r.seconds };
};

/** The figures the Receipt shows, by their labels. */
async function readings(page) {
  const lines = await page.locator('.receipt .line').evaluateAll((els) => els.map((el) => [el.querySelector('.lab').textContent.trim(), el.querySelector('.val').textContent.trim()]));
  return Object.fromEntries(lines);
}

const measured = (page) => page.locator('.receipt').waitFor({ timeout: 30_000 });

/** Every worker's answers held back a while (the MP3 encoder's): work long enough to cancel. */
const slowWorker = (page, ms = 1000) =>
  page.addInitScript((ms) => {
    const Real = window.Worker;
    window.Worker = class extends Real {
      set onmessage(f) {
        super.onmessage = f && ((e) => setTimeout(() => f.call(this, e), ms));
      }
      get onmessage() {
        return super.onmessage;
      }
    };
  }, ms);

export default {
  async 'a 1 kHz tone at −23 dBFS reads −23.0 LUFS, and brought to −14 it reads −14.0'({ page, open, drop, save, assert, sees, choose, shot }) {
    await open('/loudness');
    await choose('Target', '−14 LUFS');
    await choose('Format', 'WAV');
    await choose('Bit depth', '24-bit');
    await drop('audio4-sine-23.wav');
    await measured(page);
    const r = await readings(page);
    assert.equal(r.Integrated, '−23.0 LUFS');
    assert.equal(r['Loudness range'], '0.0 LU');
    assert.equal(r['Momentary max'], '−23.0 LUFS');
    assert.equal(r['Short-term max'], '−23.0 LUFS');
    assert.equal(r['Sample peak'], '−23.0 dBFS');
    assert.equal(r['True peak'], '−23.0 dBTP');
    await sees('Spotify, YouTube');
    await sees('No limiter');
    const result = page.locator('[data-result]');
    near(assert, Number(await result.getAttribute('data-gain')), 9, 0.05, 'gain');
    assert.match(await result.innerText(), /−14\.0 LUFS[\s\S]*\+9\.0 dB/);
    await page.locator('.chart[role=img]').waitFor();
    assert.match(await page.locator('.chart[role=img]').getAttribute('aria-label'), /integrated −23\.0 LUFS/);
    await shot('one-1280', 1280);
    await shot('one-390', 390);
    const out = await save({ timeout: 60_000 });
    assert.equal(out.name, 'audio4-sine-23-14lufs.wav');
    const wav = readWav(out.bytes);
    assert.deepEqual([wav.riff, wav.wave, wav.tag, wav.bits, wav.channels, wav.rate, wav.mask], ['RIFF', 'WAVE', 0xfffe, 24, 2, 48000, 3]);
    assert.equal(wav.riffSize, out.bytes.length - 8);
    near(assert, wav.seconds, 20, 0.01, 'seconds');
    const l = loudnessOf(wav.samples);
    near(assert, l.integrated, -14, 0.1, 'saved integrated');
    near(assert, l.truePeak, -14, 0.2, 'saved true peak');
  },

  async 'the ceiling: the gain stops where the true peak would pass −1 dBTP, and says how far short'({ page, open, drop, save, assert, choose, sees }) {
    await open('/loudness');
    await choose('Target', '−14 LUFS');
    await choose('Format', 'WAV');
    await choose('Bit depth', '16-bit');
    await drop('audio4-peaky.wav');
    await measured(page);
    const r = await readings(page);
    assert.equal(r['Sample peak'], '−2.0 dBFS');
    assert.match(r.Integrated, /^−26\.[789] LUFS$/);
    const short = Number(await page.locator('[data-short]').getAttribute('data-short'));
    near(assert, short, 11.8, 0.3, 'LU short');
    await sees('Only a limiter gets it there');
    await sees('With dither');
    const out = await save({ timeout: 60_000 });
    const wav = readWav(out.bytes);
    assert.deepEqual([wav.tag, wav.bits, wav.channels, wav.rate], [1, 16, 2, 48000]);
    const l = loudnessOf(wav.samples);
    assert.ok(l.truePeak <= -0.95, `peak under the ceiling: ${l.truePeak}`);
    near(assert, l.truePeak, -1, 0.1, 'right at it');
    near(assert, l.integrated, -14 - short, 0.15, 'as loud as it said');
  },

  async 'a video’s sound comes out as a 48 kHz MP3 at the bitrate chosen, measured −14 again'({ page, open, drop, save, assert, choose }) {
    await open('/loudness');
    await choose('Target', '−14 LUFS');
    await choose('Format', 'MP3');
    await choose('Bitrate', '256 kbps');
    await drop('clip.mp4');
    await measured(page);
    const out = await save({ timeout: 60_000 });
    assert.equal(out.name, 'clip-14lufs.mp3');
    const m = mp3(out.bytes);
    assert.ok(m.mpeg1 && m.layer3, 'MPEG-1 Layer III');
    assert.deepEqual([m.kbps, m.rate, m.channels], [256, 48000, 2]);
    assert.equal(m.end, out.bytes.length, 'nothing but frames');
    near(assert, m.seconds, 4, 0.15, 'seconds');
    const back = await measureInPage(page, out.bytes);
    near(assert, back.integrated, -14, 0.3, 'the MP3 measured');
  },

  async 'a big phone video: only its sound is read into memory, measured and saved'({ page, open, drop, save, assert }) {
    // What decodeAudioData is given: the sound alone, not the 94 MB video.
    await page.addInitScript(() => {
      const decode = OfflineAudioContext.prototype.decodeAudioData;
      window.__decoded = [];
      OfflineAudioContext.prototype.decodeAudioData = function (bytes, ...rest) {
        window.__decoded.push(bytes.byteLength);
        return decode.call(this, bytes, ...rest);
      };
    });
    await open('/loudness');
    await drop('video-big.mov');
    await measured(page);
    const out = await save({ timeout: 60_000 });
    assert.ok(out.bytes.length > 0);
    const decoded = await page.evaluate(() => window.__decoded);
    assert.ok(decoded.length && decoded.every((n) => n < 2e6), `decoded ${decoded.join(', ')} bytes`);
  },

  async 'several files: a table, each to its own gain, every file saved'({ page, open, drop, save, assert, choose, sees, shot }) {
    await open('/loudness');
    await choose('Target', '−23 LUFS');
    await choose('Format', 'WAV');
    await choose('Bit depth', '24-bit');
    await drop(['audio4-sine-23.wav', 'audio4-steps.wav', 'audio4-song.m4a']);
    await page.locator('[data-row] [data-i]').nth(2).waitFor({ timeout: 60_000 });
    const rows = await page.locator('[data-row]').evaluateAll((els) => els.map((el) => [el.dataset.row, el.querySelector('[data-i]')?.dataset.i, el.querySelector('.gain')?.textContent.replace(/\s+/g, ' ').trim()]));
    assert.equal(rows.length, 3);
    near(assert, Number(rows[0][1]), -23, 0.1, 'sine');
    near(assert, Number(rows[1][1]), -22.6, 0.15, 'steps (ffmpeg says −22.6)');
    near(assert, Number(rows[2][1]), -22.6, 0.25, 'the AAC');
    assert.match(rows[0][2], /±0\.0$/);
    // The steps' range is Tech 3342's case 1.
    await page.getByRole('button', { name: 'Show audio4-steps.wav' }).click();
    await page.waitForFunction(() => document.querySelector('.receipt h3')?.textContent.includes('audio4-steps.wav'));
    near(assert, Number((await readings(page))['Loudness range'].replace(' LU', '')), 10, 1, 'range');
    await sees('3 files, each to its own gain');
    await shot('table-1280', 1280);
    await shot('table-390', 390);
    const outs = await save({ count: 3, timeout: 90_000 });
    assert.deepEqual(outs.map((o) => o.name).sort(), ['audio4-sine-23-23lufs.wav', 'audio4-song-23lufs.wav', 'audio4-steps-23lufs.wav']);
    for (const o of outs) near(assert, loudnessOf(readWav(o.bytes).samples).integrated, -23, 0.1, o.name);
  },

  async '5.0: the surrounds weighted, every channel kept in an extensible WAV, MP3 saved as WAV'({ page, open, drop, save, assert, choose, sees }) {
    await open('/loudness');
    await choose('Target', '−16 LUFS');
    await choose('Format', 'MP3');
    await drop('audio4-5ch.wav');
    await measured(page);
    assert.equal((await readings(page)).Integrated, '−23.0 LUFS');
    await sees('has 5 channels and an MP3 holds two');
    const out = await save({ timeout: 60_000 });
    assert.equal(out.name, 'audio4-5ch-16lufs.wav');
    const wav = readWav(out.bytes);
    assert.deepEqual([wav.tag, wav.channels, wav.mask], [0xfffe, 5, 0x607]);
    near(assert, loudnessOf(wav.samples).integrated, -16, 0.1, '5.0 at −16');
  },

  async 'a target of your own, typed with or without its minus; one out of range says so'({ page, open, drop, assert, choose, sees, fill }) {
    await open('/loudness');
    await choose('Target', 'Own');
    await fill('Your target in LUFS', '18');
    await drop('audio4-sine-23.wav');
    await measured(page);
    near(assert, Number(await page.locator('[data-result]').getAttribute('data-gain')), 5, 0.05, 'to −18');
    await fill('Your target in LUFS', '-3');
    await sees('A target between −40 and −5 LUFS.');
    assert.ok(await page.locator('button.save').isDisabled(), 'nothing to save');
    await fill('Your target in LUFS', '−20,5');
    near(assert, Number(await page.locator('[data-result]').getAttribute('data-gain')), 2.5, 0.05, 'to −20.5');
    // Kept for the next visit (once the new file is made and read for the next tools: WebKit throws
    // when a page leaves in the middle of reading a blob).
    await page.waitForFunction(() => document.querySelector('button.save') && !document.querySelector('button.save').disabled);
    await page.locator('nav.next').waitFor();
    await page.waitForTimeout(300);
    await page.reload();
    await page.waitForSelector('main[data-ready]');
    assert.equal(await page.getByLabel('Your target in LUFS').inputValue(), '−20,5');
  },

  async 'Cancel stops the writing and keeps the measurement, without a failure; Start again finishes it'({ page, open, drop, save, assert, sees, choose }) {
    await slowWorker(page);
    await open('/loudness');
    await choose('Format', 'MP3');
    await drop('audio4-sine-23.wav');
    await measured(page);
    await sees('Writing audio4-sine-23.wav');
    await page.locator('dl.spec').getByRole('button', { name: 'Cancel', exact: true }).click();
    await sees('Stopped.');
    await page.waitForTimeout(1500);
    assert.ok(await page.locator('button.save').isDisabled(), 'nothing to save');
    assert.equal(await page.locator('.note.bad').count(), 0, 'no failure');
    assert.equal((await readings(page)).Integrated, '−23.0 LUFS', 'the measurement stays');
    await page.getByRole('button', { name: 'Start again', exact: true }).click();
    const out = await save({ timeout: 60_000 });
    assert.equal(out.name, 'audio4-sine-23-14lufs.mp3');
  },

  async 'too short to measure, and not a sound'({ page, open, drop, sees, assert }) {
    await open('/loudness');
    await drop('audio4-blip.wav');
    await sees('audio4-blip.wav is too quiet to measure (or under 0.4 s).');
    assert.equal(await page.locator('.receipt').count(), 0);
    await open('/loudness');
    await drop('notes.txt');
    await sees('notes.txt isn’t a sound or a video.');
  },

  async 'a track dropped on the home is suggested here, and opens measured'({ page, open, drop, sees, assert }) {
    await open('/');
    await drop('audio4-sine-23.wav');
    await page.getByRole('link', { name: /How loud is it/ }).first().click();
    await page.waitForSelector('main[data-ready]');
    await measured(page);
    assert.equal((await readings(page)).Integrated, '−23.0 LUFS');
    await sees('audio4-sine-23.wav');
  },

  async 'German, and dark or light by the page'({ page, open, drop, sees }) {
    await page.addInitScript(() => localStorage.setItem('fundus:prefs', JSON.stringify({ language: 'de' })));
    await open('/loudness');
    await drop('audio4-sine-23.wav');
    await measured(page);
    await sees('Integriert');
    await sees('Nur Verstärkung, der True Peak bleibt unter −1,0 dBTP.');
    await sees('−23,0 LUFS');
  },

  async 'fits a phone'({ page, open, drop, fitsPhone }) {
    await open('/loudness');
    await drop(['audio4-sine-23.wav', 'audio4-peaky.wav']);
    await page.locator('[data-row] [data-i]').nth(1).waitFor({ timeout: 60_000 });
    await fitsPhone();
  },

  ...phoneTests('a long German file name fits a phone', async (t) => {
    await t.open('/loudness');
    // One file: no rows, the receipt and the result.
    await t.page.locator('input[type=file]').first().setInputFiles([await longNamed(t, 'audio4-sine-23.wav', 'wav', 'audio/wav')]);
    await t.page.locator('.receipt').waitFor({ timeout: 30_000 });
    await t.fitsPhone();
    // Two: a row each, the second under the same long name with another ending.
    const second = await longNamed(t, 'audio4-peaky.wav', 'wav', 'audio/wav');
    await t.page.locator('input[type=file]').first().setInputFiles([{ ...second, name: second.name.replace('.wav', '_2.wav') }]);
    await t.page.locator('[data-row] [data-i]').nth(1).waitFor({ timeout: 60_000 });
    await t.fitsPhone();
  }),
};
