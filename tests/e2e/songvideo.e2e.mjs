// F-309 Song to video, with song.mp3 (20 s, its cover red over blue, a title and an artist), bare.wav
// (no tags) and green.png. Every video is read back by ffprobe and single frames by ffmpeg.

import { execFileSync } from 'node:child_process';
import { mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { longNamed, phoneTests } from './preview.mjs';

async function read(out) {
  const file = path.join(await mkdtemp(path.join(os.tmpdir(), 'songvideo-')), 'out.mp4');
  await writeFile(file, out.bytes);
  const p = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-count_packets', '-show_format', '-show_streams', '-of', 'json', file]));
  const video = p.streams.find((s) => s.codec_type === 'video');
  const audio = p.streams.find((s) => s.codec_type === 'audio');
  /** The frame at `t`, as RGB. */
  const frame = (t) => {
    const raw = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(t), '-i', file, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 26 });
    return (x, y) => {
      const i = (Math.round(y * (video.height - 1)) * video.width + Math.round(x * (video.width - 1))) * 3;
      return [raw[i], raw[i + 1], raw[i + 2]];
    };
  };
  const volume = () => Number(/max_volume: (-?[\d.]+)/.exec(String(execFileSync('sh', ['-c', `ffmpeg -hide_banner -i "$0" -af volumedetect -f null - 2>&1`, file])))?.[1]);
  return { video, audio, format: p.format, frame, volume };
}

const near = (assert, a, b, e, what) => assert.ok(Math.abs(a - b) <= e, `${what}: ${a}, expected ${b} ± ${e}`);
const like = (assert, got, want, what, by = 40) => assert.ok(got.every((v, i) => Math.abs(v - want[i]) <= by), `${what}: ${got}, expected about ${want}`);
const preview = (page) => page.getByRole('img', { name: /Preview|Place the picture/ }).waitFor();
async function type(page, label, text) {
  const field = page.getByLabel(label, { exact: true });
  await field.fill(text);
  await field.press('Enter');
}
const make = (page) => page.getByRole('button', { name: 'Make the video' }).click();
const [RED, BLUE, GREEN] = [[208, 48, 48], [48, 80, 192], [48, 160, 80]];

export default {
  async 'a song alone: its cover, title and artist, two seconds of it as a widescreen MP4 with the bars'({ open, drop, page, save, choose, assert, sees, engine }) {
    await open('/song-to-video');
    await drop('song.mp3');
    await preview(page);
    await sees('Cover from the song');
    assert.equal(await page.getByLabel('Title', { exact: true }).inputValue(), 'Morning Bars');
    assert.equal(await page.getByLabel('Artist', { exact: true }).inputValue(), 'The Fixtures');
    await choose('Size', '720p');
    await type(page, 'Start', '4');
    await type(page, 'End', '6');
    await make(page);
    const out = await save({ timeout: 90_000 });
    assert.equal(out.name, 'song-video.mp4');
    const v = await read(out);
    assert.deepEqual([v.video.width, v.video.height], [1280, 720]);
    if (engine === 'webkit') assert.equal(v.video.codec_name, 'h264');
    near(assert, Number(v.format.duration), 2, 0.12, 'the length');
    assert.equal(Number(v.video.nb_read_packets), 60);
    assert.equal(v.format.tags.title, 'Morning Bars');
    const at = v.frame(1);
    like(assert, at(0.5, 0.2), RED, 'the cover’s upper half');
    assert.ok(v.volume() > -12, `the sound: ${v.volume()} dB`);
  },

  async 'a picture and a song dropped together: the picture counts, filling an upright video'({ open, drop, page, save, choose, assert, sees }) {
    await open('/song-to-video');
    await drop(['song.mp3', 'green.png']);
    await preview(page);
    await sees('green.png');
    await choose('Shape', '9:16');
    await choose('Picture', 'Fills it');
    await choose('Moves', 'Nothing');
    await choose('Size', '720p');
    await page.getByLabel('Title', { exact: true }).fill('');
    await page.getByLabel('Artist', { exact: true }).fill('');
    await type(page, 'End', '2');
    await make(page);
    const v = await read(await save({ timeout: 90_000 }));
    assert.deepEqual([v.video.width, v.video.height], [720, 1280]);
    // Nothing moves: ten frames a second.
    assert.equal(Number(v.video.nb_read_packets), 20);
    const at = v.frame(0.5);
    for (const [x, y] of [[0.02, 0.02], [0.98, 0.5], [0.5, 0.98]]) like(assert, at(x, y), GREEN, `at ${x}, ${y}`);
  },

  async 'the record turns: half a turn on, the label’s halves have changed places'({ open, drop, page, save, choose, assert }) {
    await open('/song-to-video');
    await drop('song.mp3');
    await preview(page);
    await choose('Shape', '1:1');
    await choose('Picture', 'Record');
    await choose('Moves', 'Nothing');
    await choose('Size', '720p');
    await page.getByLabel('Title', { exact: true }).fill('');
    await page.getByLabel('Artist', { exact: true }).fill('');
    await type(page, 'End', '2');
    await make(page);
    const v = await read(await save({ timeout: 90_000 }));
    like(assert, v.frame(0)(0.5, 0.4), RED, 'the start');
    like(assert, v.frame(0.9)(0.5, 0.4), BLUE, 'half a turn on');
  },

  async 'without a picture: a colour, words that read on it, and the name taken from the file'({ open, drop, page, save, choose, assert, sees }) {
    await open('/song-to-video');
    await drop('bare.wav');
    await preview(page);
    await sees('Drop a picture here');
    assert.equal(await page.getByLabel('Title', { exact: true }).inputValue(), 'bare');
    await choose('Shape', '1:1');
    await choose('Moves', 'Waveform');
    await choose('Size', '720p');
    await type(page, 'End', '1');
    await make(page);
    const v = await read(await save({ timeout: 90_000 }));
    like(assert, v.frame(0.5)(0.02, 0.02), [31, 42, 68], 'the ground', 16);
  },

  async 'the picture is placed by dragging, by keys and by the slider, and never leaves a gap'({ open, drop, page, choose, assert }) {
    await open('/song-to-video');
    await drop('song.mp3');
    await preview(page);
    await choose('Picture', 'Fills it');
    await choose('Moves', 'Nothing');
    const pixel = (x, y) => page.locator('canvas.placing').evaluate((c, [x, y]) => [...c.getContext('2d').getImageData(Math.round(x * (c.width - 1)), Math.round(y * (c.height - 1)), 1, 1).data].slice(0, 3), [x, y]);
    // A square cover in 16:9: its middle, where red meets blue, is the frame's.
    like(assert, await pixel(0.5, 0.4), RED, 'above the middle');
    const box = await page.locator('canvas.placing').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 - 600, { steps: 6 });
    await page.mouse.up();
    like(assert, await pixel(0.5, 0.3), BLUE, 'dragged up');
    assert.ok((await pixel(0.5, 0.995))[2] > 40, 'no gap at the bottom');
    const canvas = page.locator('canvas.placing');
    for (let i = 0; i < 12; i++) await canvas.press('Shift+ArrowDown');
    like(assert, await pixel(0.5, 0.1), RED, 'moved down by keys');
    await page.getByLabel('Closer', { exact: true }).last().fill('3');
    like(assert, await pixel(0.02, 0.02), RED, 'closer');
  },

  async 'a change after making offers the button again; Cancel stops'({ open, drop, page, choose, assert }) {
    await open('/song-to-video');
    await drop('song.mp3');
    await preview(page);
    await make(page);
    await page.getByText('Making the video…').waitFor();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await page.getByRole('button', { name: 'Make the video' }).waitFor();
    await choose('Size', '720p');
    await type(page, 'End', '1');
    await make(page);
    await page.locator('button.save').waitFor({ timeout: 90_000 });
    assert.equal(await page.getByLabel('The finished video').count(), 1);
    await choose('Moves', 'Slow zoom');
    await page.getByRole('button', { name: 'Make the video' }).waitFor();
    assert.equal(await page.locator('button.save').count(), 0);
  },

  async 'the picture through Resize & crop first: the song waits, and the result comes back to it'({ open, drop, page, choose, assert, sees }) {
    await open('/song-to-video');
    await drop('song.mp3');
    await preview(page);
    await type(page, 'Start', '3');
    await type(page, 'End', '8');
    await page.getByLabel('Title', { exact: true }).fill('Mine now');
    await page.getByRole('button', { name: 'Resize & crop' }).click();
    await page.waitForURL(/resize-and-crop/);
    const back = page.getByRole('link', { name: /Song to video/ });
    await back.waitFor({ timeout: 30_000 });
    assert.match(await page.locator('.next a').first().innerText(), /Song to video/);
    await back.click();
    await preview(page);
    assert.equal(await page.getByLabel('Title', { exact: true }).inputValue(), 'Mine now');
    assert.equal(await page.getByLabel('Start', { exact: true }).inputValue(), '0:03.00');
    assert.equal(await page.getByLabel('End', { exact: true }).inputValue(), '0:08.00');
    // A picture that was chosen now, no longer the song's own cover.
    await sees('cover-');
  },

  async 'a picture that opens slowly still counts over the song’s cover, and a new song leaves a waiting one behind'({ open, drop, page, assert, sees }) {
    await page.addInitScript(() => {
      const real = window.createImageBitmap;
      window.createImageBitmap = async (what, ...rest) => {
        if (what instanceof File && what.name === 'green.png') await new Promise((r) => setTimeout(r, 2500));
        return real(what, ...rest);
      };
    });
    await open('/song-to-video');
    await drop(['song.mp3', 'green.png']);
    await sees('green.png');
    await page.waitForTimeout(500);
    assert.equal(await page.getByText('Cover from the song').count(), 0);
    // The song set aside, its picture gone to another tool; then a new song comes in from the home.
    await page.getByRole('button', { name: 'Resize & crop' }).click();
    await page.waitForURL(/resize-and-crop/);
    await page.getByRole('link', { name: 'All tools' }).or(page.getByRole('button', { name: 'All tools' })).first().click();
    const leave = page.getByRole('button', { name: /^Leave/ });
    await Promise.race([leave.waitFor().then(() => leave.click()), page.waitForURL(/\/$/)]);
    await page.waitForURL(/\/$/);
    await drop('bare.wav');
    await page.getByRole('link', { name: /Song to video/ }).first().click();
    await preview(page);
    assert.equal(await page.getByLabel('Title', { exact: true }).inputValue(), 'bare');
    assert.equal(await page.getByText('green.png').count(), 0);
  },

  async 'on a photo, the song is asked for; the photo stays'({ open, drop, page, sees }) {
    await open('/song-to-video');
    await drop('green.png');
    await sees('green.png');
    await drop('bare.wav');
    await preview(page);
    await sees('green.png');
  },

  ...phoneTests('fits a phone in every shape, the preview staying in sight', async ({ open, page, bytes, fitsPhone, shot, assert }, language) => {
    await open('/song-to-video');
    await fitsPhone();
    await page.locator('input[type=file]').first().setInputFiles(await longNamed({ bytes }, 'song.mp3', 'mp3', 'audio/mpeg'));
    await page.locator('figure.look canvas').waitFor();
    for (const shape of ['16:9', '1:1', '4:5', '9:16']) {
      await page.getByRole('radio', { name: shape, exact: true }).click();
      await fitsPhone();
    }
    await page.getByRole('radio', { name: language === 'de' ? 'Platte' : 'Record', exact: true }).click();
    await fitsPhone();
    await shot(`phone-${language}`, 390);
    await page.getByRole('radio', { name: '16:9', exact: true }).click();
    await shot(`desk-${language}`, 1280);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('#sv-artist').scrollIntoViewIfNeeded();
    const box = await page.locator('figure.look').boundingBox();
    assert.ok(box.y >= 0 && box.y < 120, `the preview at ${box.y}`);
  }),
};
