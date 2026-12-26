// F-308 Trim a song, with song.mp3 and bare.wav (tests/fixtures/make-song.mjs): 20 s at 125 BPM in
// four, the first bar a quarter of a second in, the MP3 with a title, an artist and a cover. A bar is
// 1.92 s. The cut is read back sample for sample from the WAV, and by ffprobe from the MP3.

import { execFileSync } from 'node:child_process';
import { mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { longNamed, phoneTests } from './preview.mjs';

const BAR = 1.92;
const FIRST = 0.25;

/** A 16-bit stereo WAV's left channel. */
const left = (bytes) => {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const n = v.getUint32(40, true) / 4;
  return Float32Array.from({ length: n }, (_, i) => v.getInt16(44 + i * 4, true) / 32768);
};

async function probe(out) {
  const file = path.join(await mkdtemp(path.join(os.tmpdir(), 'songcut-')), out.name);
  await writeFile(file, out.bytes);
  return JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', file]));
}

const near = (assert, a, b, e, what) => assert.ok(Math.abs(a - b) <= e, `${what}: ${a}, expected ${b} ± ${e}`);
const strip = (page) => page.getByRole('slider', { name: 'Start of the part kept' }).waitFor();
const value = async (page, name) => Number(await page.getByRole('slider', { name, exact: true }).getAttribute('aria-valuenow'));
/** Types into an edge's field and leaves it. */
async function type(page, label, text) {
  const field = page.getByLabel(label, { exact: true });
  await field.fill(text);
  await field.press('Enter');
}
const listened = (page) => page.getByRole('textbox', { name: 'Tempo' }).waitFor();

export default {
  async 'cut on typed times, as a WAV: the very samples between them'({ open, drop, page, save, choose, assert, sees, bytes }) {
    await open('/trim-a-song');
    await drop('bare.wav');
    await strip(page);
    await sees('Nothing cut yet.');
    await choose('Format', 'WAV');
    await type(page, 'Start', '0:03.50');
    await type(page, 'End', '0:07.25');
    const out = await save();
    assert.equal(out.name, 'bare-trimmed.wav');
    const [cut, whole] = [left(out.bytes), left(await bytes('bare.wav'))];
    assert.equal(cut.length, 3.75 * 44100);
    const from = 3.5 * 44100;
    let worst = 0;
    for (let i = 0; i < cut.length; i++) worst = Math.max(worst, Math.abs(cut[i] - whole[from + i]));
    assert.ok(worst < 2 / 32768, `off by ${worst}`);
  },

  async 'on bars: the tempo is found, “from bar 3 to bar 7” is four bars starting on the kick, five with bar 7'({ open, drop, page, save, choose, assert, sees, bytes }) {
    await open('/trim-a-song');
    await drop('bare.wav');
    await strip(page);
    await choose('Cut on', 'Bars');
    await listened(page);
    near(assert, Number(await page.getByRole('textbox', { name: 'Tempo' }).inputValue()), 125, 0.1, 'the tempo');
    await choose('Format', 'WAV');
    await type(page, 'From bar', '3');
    await type(page, 'To bar', '7');
    await sees('4 bars');
    const cut = left((await save()).bytes);
    near(assert, cut.length / 44100, 4 * BAR, 0.01, 'the length');
    // Where the cut lies in the song: on bar 3's kick, give or take what a detected beat may be off.
    near(assert, await value(page, 'Start of the part kept'), FIRST + 2 * BAR, 0.03, 'the start');
    assert.ok((await bytes('bare.wav')).length > cut.length * 4);
    // With the end bar: the number stays, the cut grows by a bar. Undo takes both back.
    const to = page.getByLabel('To bar', { exact: true });
    const include = page.getByRole('switch', { name: 'Include the end bar' });
    assert.equal(await include.getAttribute('aria-checked'), 'false');
    await include.click();
    await sees('5 bars');
    assert.equal(await to.inputValue(), '7');
    near(assert, left((await save()).bytes).length / 44100, 5 * BAR, 0.01, 'the length with bar 7');
    await page.getByRole('button', { name: 'Undo' }).last().click();
    await sees('4 bars');
    assert.equal(await to.inputValue(), '7');
    // Beats count the same way.
    await choose('Cut on', 'Beats');
    assert.equal(await page.getByLabel('To beat', { exact: true }).inputValue(), '7.1');
    await sees('16 beats');
    await page.getByRole('switch', { name: 'Include the end beat' }).click();
    await sees('17 beats');
    // The whole song stays whole, whichever way it's counted.
    await page.getByRole('button', { name: 'Whole song' }).click();
    await page.getByRole('switch', { name: 'Include the end beat' }).click();
    assert.equal(await page.getByRole('button', { name: 'Whole song' }).isDisabled(), true);
  },

  async 'an MP3 stays one, with its title, artist and cover; a fade alone counts as a change'({ open, drop, page, save, choose, assert }) {
    await open('/trim-a-song');
    await drop('song.mp3');
    await strip(page);
    await choose('Fade out', '5 s');
    const out = await save();
    assert.equal(out.name, 'song-trimmed.mp3');
    const p = await probe(out);
    assert.equal(p.format.tags.title, 'Morning Bars');
    assert.equal(p.format.tags.artist, 'The Fixtures');
    near(assert, Number(p.format.duration), 20, 0.1, 'the length');
    const audio = p.streams.find((s) => s.codec_type === 'audio');
    assert.equal(audio.codec_name, 'mp3');
    near(assert, Number(audio.bit_rate), 320_000, 4000, 'the bitrate');
    assert.ok(p.streams.some((s) => s.disposition.attached_pic === 1), 'the cover');
  },

  async 'the fades are in the samples: silent at both ends, untouched in the middle'({ open, drop, page, save, choose, assert, bytes }) {
    await open('/trim-a-song');
    await drop('bare.wav');
    await strip(page);
    await choose('Format', 'WAV');
    await choose('Fade in', '3 s');
    await choose('Fade out', '5 s');
    const [cut, whole] = [left((await save()).bytes), left(await bytes('bare.wav'))];
    assert.equal(cut.length, whole.length);
    const loud = (x, a, b) => x.subarray(a * 44100, b * 44100).reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    near(assert, loud(cut, 8, 12), loud(whole, 8, 12), 1e-3, 'the middle');
    assert.ok(loud(cut, 0, 0.4) < loud(whole, 0, 0.4) * 0.2, 'the start');
    assert.ok(loud(cut, 19.6, 20) < loud(whole, 19.6, 20) * 0.15, 'the end');
  },

  async 'dragged with the mouse on bars, an edge sits on a bar line; the playhead goes anywhere'({ open, drop, page, choose, assert }) {
    await open('/trim-a-song');
    await drop('bare.wav');
    await strip(page);
    await choose('Cut on', 'Bars');
    await listened(page);
    const track = await page.locator('.track').boundingBox();
    const x = (t) => track.x + (t / 20) * track.width;
    const y = track.y + track.height / 2;
    await page.mouse.move(x(0) - 8, y);
    await page.mouse.down();
    await page.mouse.move(x(6.4), y, { steps: 8 });
    await page.mouse.up();
    const start = await value(page, 'Start of the part kept');
    const bars = (start - FIRST) / BAR;
    near(assert, bars, Math.round(bars), 0.02, 'the start, in bars');
    near(assert, start, FIRST + 3 * BAR, 0.05, 'the nearest one');
    await page.mouse.click(x(12.9), y);
    near(assert, await value(page, 'Playhead'), 12.9, 0.05, 'the playhead');
    // I and O put the edges at the playhead: on the nearest bar.
    await page.keyboard.press('o');
    near(assert, await value(page, 'End of the part kept'), FIRST + 7 * BAR, 0.06, 'O');
    // A step on the grid with the arrows.
    await page.getByRole('slider', { name: 'End of the part kept' }).press('ArrowLeft');
    near(assert, await value(page, 'End of the part kept'), FIRST + 6 * BAR, 0.06, 'a bar back');
    await page.getByRole('button', { name: 'Whole song' }).click();
    assert.equal(await value(page, 'Start of the part kept'), 0);
  },

  async 'the tempo put right: typed, halved, three beats in a bar, a bar line at the playhead'({ open, drop, page, choose, assert, sees }) {
    await open('/trim-a-song');
    await drop('bare.wav');
    await strip(page);
    await choose('Cut on', 'Bars');
    await listened(page);
    const tempo = page.getByRole('textbox', { name: 'Tempo' });
    await tempo.fill('100');
    await page.waitForTimeout(900);
    await type(page, 'From bar', '2');
    await type(page, 'To bar', '4');
    await sees('0:04.80');
    await page.getByRole('button', { name: 'Twice the tempo' }).click();
    assert.equal(await tempo.inputValue(), '200');
    await choose('Beats in a bar', '3');
    await type(page, 'From bar', '4');
    await type(page, 'To bar', '4');
    await sees('0:00.90');
    await page.getByRole('slider', { name: 'Playhead' }).press('Home');
    await page.getByRole('button', { name: 'A bar starts here' }).click();
    await type(page, 'From bar', '2');
    near(assert, await value(page, 'Start of the part kept'), 0.9, 0.01, 'bar 2, counted from the start');
  },

  async 'a closer look: the buttons, the wheel, and the small map that moves it along'({ open, drop, page, assert }) {
    await open('/trim-a-song');
    await drop('bare.wav');
    await strip(page);
    const map = page.getByRole('slider', { name: 'Move along the song' });
    assert.equal(await map.count(), 0);
    await page.getByRole('button', { name: 'Closer' }).click();
    await map.waitFor();
    const track = await page.locator('.track').boundingBox();
    await page.mouse.move(track.x + track.width / 2, track.y + 60);
    await page.keyboard.down('Control');
    await page.mouse.wheel(0, -300);
    await page.keyboard.up('Control');
    await map.press('End');
    assert.ok(Number(await map.getAttribute('aria-valuenow')) >= 12);
    for (let i = 0; i < 6 && (await map.count()); i++) await page.getByRole('button', { name: 'Further away' }).click();
    assert.equal(await map.count(), 0);
  },

  async 'Play moves the playhead and stops at the cut’s end; Space pauses'({ open, drop, page, assert }) {
    await open('/trim-a-song');
    await drop('bare.wav');
    await strip(page);
    await type(page, 'Start', '4');
    await type(page, 'End', '5');
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await page.getByRole('button', { name: 'Pause' }).waitFor();
    await page.getByRole('button', { name: 'Play', exact: true }).waitFor({ timeout: 6000 });
    near(assert, await value(page, 'Playhead'), 5, 0.02, 'the end of the cut');
    await page.getByRole('button', { name: 'Play the cut' }).click();
    await page.getByRole('button', { name: 'Pause' }).waitFor();
    await page.keyboard.press('Space');
    await page.getByRole('button', { name: 'Play', exact: true }).waitFor();
    const at = await value(page, 'Playhead');
    assert.ok(at >= 4 && at < 5, String(at));
  },

  async 'what it can’t read it says, and a bad bar too'({ open, drop, page, choose, sees }) {
    await open('/trim-a-song');
    await drop('green.png');
    await sees('green.png isn’t a sound.');
    await drop('bare.wav');
    await strip(page);
    await choose('Cut on', 'Beats');
    await listened(page);
    await type(page, 'From beat', '3.9');
    await sees('Type a bar and beat like 9.3');
  },

  async 'a song on the home is offered here, and the result goes on to Song to video'({ open, drop, page, sees }) {
    await open('/');
    await drop('song.mp3');
    await page.getByRole('button', { name: /Trim a song/ }).or(page.getByRole('link', { name: /Trim a song/ })).first().click();
    await strip(page);
    await type(page, 'End', '6');
    await page.getByRole('link', { name: /Song to video/ }).click();
    await page.getByRole('img', { name: 'Preview' }).waitFor();
    await sees('Cover from the song');
  },

  ...phoneTests('fits a phone, on times and on bars, zoomed in, with a long file name', async ({ open, page, t, bytes, fitsPhone, shot }, language) => {
    await open('/trim-a-song');
    await page.locator('input[type=file]').first().setInputFiles(await longNamed({ bytes }, 'song.mp3', 'mp3', 'audio/mpeg'));
    await page.locator('.edge.start').waitFor();
    await fitsPhone();
    await page.getByRole('radio', { name: language === 'de' ? 'Takte' : 'Bars', exact: true }).click();
    await page.locator('.tempo input').waitFor();
    await page.locator('.cell input').first().fill('3');
    await page.locator('.cell input').first().press('Enter');
    await page.locator('.looks button').last().click();
    await page.locator('button.save:not([disabled])').waitFor();
    await fitsPhone();
    await shot(`phone-${language}`, 390);
    await shot(`desk-${language}`, 1280);
  }),
};
