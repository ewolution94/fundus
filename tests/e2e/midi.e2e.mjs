// F-603 MIDI tracks, with the sample songs (tests/fixtures/smf.mjs): song.mid (format 1, a tempo
// track and four parts: Kick & Hats, Bass, Chords, Lead; 150 BPM, F minor, eight bars) and type0.mid
// (format 0: one track, bass, pad and drums on three channels, 140 BPM). Every saved file is read
// back with the tool's own reader and checked for its tracks, names, notes and tempo.

import { read, lanes, formatBpm } from '../../src/tools/midi/midi.ts';
import { longNamed, phoneTests } from './preview.mjs';

const names = (page) => page.locator('.lane input.name').evaluateAll((els) => els.map((e) => e.value));
const parsed = (bytes) => {
  const song = read(bytes);
  return { song, lanes: lanes(song, true) };
};

export default {
  async 'the song: its tempo, key, metre and length, and its four tracks'({ open, drop, page, assert, sees }) {
    await open('/midi-tracks');
    await drop('song.mid');
    await sees('4 of 4 kept');
    const facts = await page.locator('.facts').innerText();
    assert.match(facts, /150\s*BPM/);
    assert.match(facts, /Fm\s*4A/);
    assert.match(facts, /4\/4/);
    assert.match(facts, /8 bars/);
    assert.deepEqual(await names(page), ['Kick & Hats', 'Bass', 'Chords', 'Lead']);
    const meta = await page.locator('.lane .meta').allInnerTexts();
    assert.match(meta[0], /Ch 10 · Drums · TR-808 Kit · 112 notes · Closed Hi-Hat, Bass Drum 1, Hand Clap/);
    assert.match(meta[1], /Ch 2 · Bass · Synth Bass 1 · 32 notes · C#2–G#2/);
    assert.match(meta[2], /Chords · Pad 2 \(warm\).*Sustain/);
    assert.match(meta[3], /Melody · Lead 2 \(sawtooth\).*Pitch bend/);
    await sees('Format 1 · 96 ticks a beat');
  },

  async 'a track dropped and one renamed: the file holds the rest, renamed, after the tempo track'({ open, drop, page, fill, save, assert, sees }) {
    await open('/midi-tracks');
    await drop('song.mid');
    await page.getByRole('checkbox', { name: 'Keep Chords' }).click();
    await fill('Name of track 2', 'Sub Bass');
    await sees('3 of 4 tracks');
    const out = await save();
    assert.equal(out.name, 'song-tracks.mid');
    const { song, lanes: ls } = parsed(out.bytes);
    assert.equal(song.format, 1);
    assert.equal(song.tracks.length, 4);
    assert.equal(song.title, 'Bootleg Demo');
    assert.equal(formatBpm(song.tempos[0].bpm), '150');
    assert.deepEqual(ls.map((l) => l.trackName), ['Kick & Hats', 'Sub Bass', 'Lead']);
    assert.deepEqual(ls.map((l) => l.notes.length), [112, 32, 16]);
    assert.deepEqual(ls.map((l) => l.program), [25, 38, 81]);
  },

  async 'a file per track: each with the tempo track and its one part'({ open, drop, choose, save, assert }) {
    await open('/midi-tracks');
    await drop('song.mid');
    await choose('Save as', 'A file per track');
    const outs = await save({ count: 4 });
    assert.deepEqual(outs.map((o) => o.name).sort(), ['song-01-Kick & Hats.mid', 'song-02-Bass.mid', 'song-03-Chords.mid', 'song-04-Lead.mid']);
    for (const o of outs) {
      const { song, lanes: ls } = parsed(o.bytes);
      assert.equal(song.tracks.length, 2, o.name);
      assert.equal(formatBpm(song.tempos[0].bpm), '150');
      assert.equal(ls.length, 1);
      assert.ok(o.name.includes(ls[0].trackName), `${o.name} holds ${ls[0].trackName}`);
    }
  },

  async 'format 0: one lane per channel, or the track kept whole'({ open, drop, page, check, save, assert, sees }) {
    await open('/midi-tracks');
    await drop('type0.mid');
    await sees('3 of 3 kept');
    assert.deepEqual(await names(page), ['Synth Bass 1', 'Pad 2 (warm)', 'Drums']);
    const split = parsed((await save()).bytes);
    assert.deepEqual(split.lanes.map((l) => [l.trackName, l.channel]), [['Synth Bass 1', 1], ['Pad 2 (warm)', 2], ['Drums', 9]]);
    assert.equal(formatBpm(split.song.tempos[0].bpm), '140');
    assert.equal(split.song.title, 'Bootleg Demo');
    await check('Split by channel', false);
    await sees('1 of 1 kept');
    const whole = parsed((await save()).bytes);
    assert.equal(whole.song.tracks.length, 2);
    assert.equal(whole.song.splittable, true);
  },

  async 'middle C names the notes as the DAW counts'({ open, drop, choose, page, assert, sees }) {
    await open('/midi-tracks');
    await drop('song.mid');
    await choose('Middle C', 'C5');
    await sees('As FL Studio counts.');
    assert.match(await page.locator('.lane .meta').nth(1).innerText(), /C#3–G#3/);
    await choose('Middle C', 'C3');
    assert.match(await page.locator('.lane .meta').nth(1).innerText(), /C#1–G#1/);
  },

  async 'a lane’s notes open under it, zoomed and scrolled'({ open, drop, choose, page, assert }) {
    await open('/midi-tracks');
    await drop('song.mid');
    await page.getByRole('button', { name: 'Show its notes' }).nth(1).click();
    const scroller = page.locator('.detail .scroller');
    await scroller.waitFor();
    await page.waitForFunction(() => document.querySelector('.detail canvas')?.width > 0);
    const fits = await scroller.evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
    assert.ok(fits, 'at 1× the song fits');
    await choose('Zoom', '4×');
    await page.waitForFunction(() => {
      const el = document.querySelector('.detail .scroller');
      return el && el.scrollWidth > el.clientWidth * 3;
    });
    await page.getByRole('button', { name: 'Hide its notes' }).first().click();
    assert.equal(await page.locator('.detail').count(), 0);
  },

  async 'Play plays the kept tracks and Stop stops; the ruler sets where it starts'({ open, drop, page, assert }) {
    await open('/midi-tracks');
    await drop('song.mid');
    const ruler = page.getByRole('slider', { name: /Where Play starts/ });
    await ruler.focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    assert.equal(await ruler.getAttribute('aria-valuenow'), '3');
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await page.getByRole('button', { name: 'Stop', exact: true }).waitFor();
    await page.waitForFunction(() => /Bar [34]/.test(document.querySelector('.time')?.textContent ?? ''));
    assert.match(await page.locator('.time').innerText(), /^0:0[3-5] \/ 0:12/);
    await page.getByRole('button', { name: 'Stop', exact: true }).click();
    await page.getByRole('button', { name: 'Play', exact: true }).waitFor();
    assert.match(await page.locator('.time').innerText(), /Bar 3/);
  },

  async 'Space plays and stops, from the ruler too; never while a lane is renamed'({ open, drop, page, assert }) {
    await open('/midi-tracks');
    await page.locator('h1').click();
    await page.keyboard.press('Space');
    assert.equal(await page.evaluate(() => scrollY), 0, 'nothing to play: the page is left alone');
    await drop('song.mid');
    await page.getByRole('button', { name: 'Play', exact: true }).waitFor();
    await page.getByRole('slider', { name: /Where Play starts/ }).focus();
    await page.keyboard.press('Space');
    await page.getByRole('button', { name: 'Stop', exact: true }).waitFor();
    await page.keyboard.press('Space');
    await page.getByRole('button', { name: 'Play', exact: true }).waitFor();
    const name = page.locator('.lane input.name').first();
    await name.click();
    await page.keyboard.press('End');
    await page.keyboard.type(' 2');
    assert.match(await name.inputValue(), / 2$/);
    assert.equal(await page.getByRole('button', { name: 'Stop', exact: true }).count(), 0, 'typing a space plays nothing');
  },

  async 'Solo plays one track; Keep none leaves nothing to save'({ open, drop, page, assert, sees }) {
    await open('/midi-tracks');
    await drop('song.mid');
    const solo = page.getByRole('button', { name: 'Play only this track' }).nth(2);
    await solo.click();
    assert.equal(await solo.getAttribute('aria-pressed'), 'true');
    await solo.click();
    assert.equal(await solo.getAttribute('aria-pressed'), 'false');
    await page.getByRole('button', { name: 'Keep none' }).click();
    await sees('Keep at least one track to save.');
    await sees('0 of 4 kept');
    await page.getByRole('button', { name: 'Keep all' }).click();
    await sees('4 of 4 kept');
  },

  async 'a lane drags out as its own file (Chromium)'({ open, drop, page, assert, engine }) {
    if (engine !== 'chromium') return;
    await open('/midi-tracks');
    await drop('song.mid');
    const data = await page.locator('.lane .grip').nth(1).evaluate((el) => {
      const dt = new DataTransfer();
      el.dispatchEvent(new DragEvent('dragstart', { dataTransfer: dt, bubbles: true }));
      return dt.getData('DownloadURL');
    });
    assert.match(data, /^audio\/midi:song-Bass\.mid:blob:/);
  },

  async 'not MIDI, or no notes: says so'({ open, drop, sees, page, assert }) {
    await open('/midi-tracks');
    await drop('notes.txt');
    await sees('notes.txt isn’t a MIDI file.');
    assert.equal(await page.locator('.lane').count(), 0);
  },

  async 'a MIDI file dropped on the home is suggested here, with its tracks and tempo'({ open, drop, page, sees, assert }) {
    await open('/');
    await drop('song.mid');
    await sees('4 tracks at 150 BPM: see them before you import');
    const audio = await page.getByText(/make it an MP3/).count();
    assert.equal(audio, 0, 'not offered to Convert audio');
    await page.getByRole('link', { name: /MIDI tracks/ }).first().click();
    await page.waitForSelector('main[data-ready]');
    await sees('4 of 4 kept');
    await open('/');
    await drop('type0.mid');
    await sees('One track, 3 instruments: split them');
  },

  async 'fits a phone'({ open, drop, page, fitsPhone, shot }) {
    await open('/midi-tracks');
    await drop('song.mid');
    await page.getByRole('button', { name: 'Show its notes' }).first().click();
    await fitsPhone();
    await shot('phone', 390);
    await shot('desktop', 1280);
  },

  ...phoneTests('a long German file name fits a phone', async (t) => {
    await t.open('/midi-tracks');
    await t.page.locator('input[type=file]').first().setInputFiles([await longNamed(t, 'song.mid', 'mid', 'audio/midi')]);
    await t.page.getByRole('button', { name: /^(Show its notes|Noten zeigen)$/ }).first().click();
    await t.fitsPhone();
  }),
};
