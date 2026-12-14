// F-201 Trim a video, with the Video shelf's samples (tests/fixtures/make-video.mjs): video-hd.mp4
// (10 s, 1280 × 720, 25 a second, H.264 with B-frames + AAC, key frames every 2 s), video-portrait.mov
// (4 s, turned upright by its metadata), video-vp9.webm (6 s, VP9 + Opus, key frames every 2 s) and
// video-silent.mp4 (no sound). Every saved file is read back with Mediabunny in Node: its container,
// its tracks and codecs, and every frame's time, so the first and last frames are the ones at the
// edges; a copy is checked packet by packet against the original.

import { ALL_FORMATS, BufferSource, EncodedPacketSink, Input } from 'mediabunny';

/** What a saved video holds, read with Mediabunny (shared by vshrink's and gif's tests). `times`:
 *  every frame's time in the order shown. */
export async function probe(bytes) {
  const input = new Input({ source: new BufferSource(bytes), formats: ALL_FORMATS });
  const video = await input.getPrimaryVideoTrack();
  const audio = await input.getPrimaryAudioTrack();
  const out = { format: (await input.getFormat()).name, duration: await input.computeDuration(), video: null, audio: null };
  if (video) {
    const sink = new EncodedPacketSink(video);
    const times = [];
    for await (const packet of sink.packets(undefined, undefined, { metadataOnly: true })) times.push(packet.timestamp);
    times.sort((a, b) => a - b);
    out.video = {
      codec: await video.getCodec(),
      width: await video.getDisplayWidth(),
      height: await video.getDisplayHeight(),
      rotation: await video.getRotation(),
      first: times[0],
      last: times[times.length - 1],
      times,
      duration: await input.computeDuration([video]),
      frames: times.length,
    };
  }
  if (audio) out.audio = { codec: await audio.getCodec(), channels: await audio.getNumberOfChannels(), duration: await input.computeDuration([audio]) };
  input.dispose();
  return out;
}

export const near = (assert, value, expected, tolerance, what) => assert.ok(Math.abs(value - expected) <= tolerance, `${what}: ${value}, expected ${expected} ± ${tolerance}`);

/** Every frame of a saved video `fps` apart from 0, and `n` of them: none lost, none added. */
export function frames(assert, p, n, fps, what = 'frames') {
  const t = p.video.times.map((x) => x.toFixed(3));
  assert.equal(p.video.frames, n, `${what}: ${p.video.frames} frames, expected ${n} (${t.slice(0, 3).join(', ')} … ${t.slice(-3).join(', ')}; ${p.video.duration} s)`);
  near(assert, p.video.first, 0, 0.001, `${what}: the first frame at`);
  p.video.times.forEach((t, i) => near(assert, t, i / fps, 0.002, `${what}: frame ${i} at`));
}

/** A copy: each of the saved file's packets is the original's packet shown `start` seconds later,
 *  byte for byte. */
export async function copiedFrom(assert, saved, original, start) {
  const a = new Input({ source: new BufferSource(saved), formats: ALL_FORMATS });
  const b = new Input({ source: new BufferSource(original), formats: ALL_FORMATS });
  const mine = new EncodedPacketSink(await a.getPrimaryVideoTrack());
  const theirs = new EncodedPacketSink(await b.getPrimaryVideoTrack());
  let n = 0;
  for await (const packet of mine.packets()) {
    const source = await theirs.getPacket(start + packet.timestamp + 0.001);
    assert.ok(source, `no original frame at ${start + packet.timestamp}`);
    near(assert, source.timestamp, start + packet.timestamp, 0.002, 'the original frame at');
    assert.ok(Buffer.from(packet.data).equals(Buffer.from(source.data)), `frame at ${packet.timestamp} isn't the original's at ${source.timestamp}`);
    n++;
  }
  a.dispose();
  b.dispose();
  return n;
}

/**
 * The files the page keeps on the device's disk for big results (src/lib/scratch.ts), their sizes:
 * null where it has no such disk (WebKit's test windows, like a private window; results stay in
 * memory there).
 */
export async function onDisk(page) {
  return page.evaluate(async () => {
    let root;
    try {
      root = await navigator.storage.getDirectory();
    } catch {
      return null;
    }
    let dir;
    try {
      dir = await root.getDirectoryHandle('scratch');
    } catch {
      return [];
    }
    const sizes = [];
    for await (const [name, handle] of dir.entries()) if (!name.endsWith('.crswap')) sizes.push((await handle.getFile()).size);
    return sizes;
  });
}

/** Waits until the disk holds files of these sizes (or none), where there is one. */
async function disk(page, want, what) {
  const deadline = Date.now() + 5000;
  let got;
  while (Date.now() < deadline) {
    got = await onDisk(page);
    if (got === null || JSON.stringify([...got].sort()) === JSON.stringify([...want].sort())) return;
    await page.waitForTimeout(100);
  }
  throw new Error(`${what}: on the disk ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
}

/** Waits for the video to be in: its edges on the strip. */
export const edges = (page) => page.locator('.strip .edge.start').waitFor();

/** Types a time into Start or End and confirms it. */
async function type(page, label, value) {
  await page.getByLabel(label, { exact: true }).fill(value);
  await page.keyboard.press('Enter');
}

const value = (page, name) => page.getByRole('slider', { name }).getAttribute('aria-valuetext');
const seconds = (text) => {
  const [m, s] = text.replace(',', '.').split(':');
  return Number(m) * 60 + Number(s);
};

/** A point on the strip's frames, `f` of the way along (clear of the edges in the middle). */
async function along(page, f) {
  const box = await page.locator('.strip .film').boundingBox();
  return { x: box.x + box.width * f, y: box.y + box.height * 0.75 };
}

/** A finger's pointer events on the strip, as a phone sends them. */
async function finger(page, steps) {
  await page.locator('.strip .track').evaluate((track, steps) => {
    for (const [type, x, y] of steps) {
      track.dispatchEvent(new PointerEvent(type, { pointerId: 41, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true }));
    }
  }, steps);
}

export const LONG = 'Grundstücksverkehrsgenehmigungszuständigkeitsübertragungsverordnung_Urlaub_2026-11-27.mp4';

/** A sample video put in under a long German name. */
export async function dropLong(page, bytes, sample = 'video-hd.mp4', name = LONG) {
  await page.locator('input[type=file]').first().setInputFiles({ name, mimeType: 'video/mp4', buffer: Buffer.from(await bytes(sample)) });
}

/** Opens a tool in German. */
export async function german(page) {
  await page.addInitScript(() => localStorage.setItem('fundus:prefs', JSON.stringify({ language: 'de' })));
}

export default {
  async 'a start between key frames: the picture encoded again from that very frame, its first and last frames the ones at the edges'({ open, drop, page, save, assert, sees, shot }) {
    await open('/trim-a-video');
    await drop('video-hd.mp4');
    await edges(page);
    await type(page, 'Start', '3');
    await type(page, 'End', '7.5');
    // The edges sit on frames: 7.5 is between two at 25 a second.
    assert.equal(await page.getByLabel('End', { exact: true }).inputValue(), '0:07.52');
    await sees('The start isn’t on a key frame');
    await page.getByRole('button', { name: 'Start at 0:02.00, a key frame, and end at 0:07.56: saves in a moment' }).waitFor();
    await sees('0:04.52 of 0:10.00');
    await shot('encode', 1280);
    await shot('encode-phone', 390);
    const out = await save({ timeout: 90_000 });
    assert.equal(out.name, 'video-hd-trimmed.mp4');
    const p = await probe(out.bytes);
    assert.equal(p.format, 'MP4');
    assert.equal(p.video.codec, 'avc');
    assert.deepEqual([p.video.width, p.video.height], [1280, 720]);
    // From the frame at 3.00 to the one at 7.48: 113 frames, none more, none less.
    frames(assert, p, 113, 25);
    near(assert, p.video.duration, 4.52, 0.01, 'picture seconds');
    assert.equal(p.audio.codec, 'aac');
    near(assert, p.audio.duration, 4.52, 0.1, 'sound seconds');
    await sees('MP4 · H.264 · AAC');
  },

  async 'snapped to a key frame: copied as it is, in a moment, frame for frame from the start edge to the end edge'({ open, drop, page, save, assert, sees, shot, bytes }) {
    await open('/trim-a-video');
    await drop('video-hd.mp4');
    await edges(page);
    await type(page, 'Start', '3');
    await type(page, 'End', '7.5');
    await page.getByRole('button', { name: /^Start at 0:02\.00, a key frame/ }).click();
    await sees('On a key frame: copied as it is, in a moment.');
    assert.equal(await page.getByLabel('Start', { exact: true }).inputValue(), '0:02.00');
    // 7.52 isn't a clean end (the frame at 7.48 is decoded after it); 7.56 is.
    assert.equal(await page.getByLabel('End', { exact: true }).inputValue(), '0:07.56');
    await sees('0:05.56 of 0:10.00');
    assert.equal(await page.getByRole('button', { name: /saves in a moment/ }).count(), 0, 'nothing more to snap');
    const out = await save();
    const p = await probe(out.bytes);
    assert.equal(p.video.codec, 'avc');
    // The frames at 2.00 to 7.52, the original's own.
    frames(assert, p, 139, 25);
    assert.equal(await copiedFrom(assert, out.bytes, await bytes('video-hd.mp4'), 2), 139);
    assert.equal(p.audio.codec, 'aac');
    near(assert, p.audio.duration, 5.56, 0.1, 'sound seconds');
    await shot('copy', 1280);
    await shot('copy-phone', 390);
  },

  async 'without the sound: the picture alone, on a key frame, copied'({ open, drop, page, save, assert, check, sees, bytes }) {
    await open('/trim-a-video');
    await drop('video-hd.mp4');
    await edges(page);
    await type(page, 'Start', '4');
    await type(page, 'End', '6');
    await check('Leave out the sound', true);
    await sees('On a key frame: copied as it is');
    const out = await save();
    const p = await probe(out.bytes);
    assert.equal(p.audio, null, 'no sound track');
    frames(assert, p, 50, 25);
    await copiedFrom(assert, out.bytes, await bytes('video-hd.mp4'), 4);
    await sees('MP4 · H.264, no sound');
  },

  async 'a WebM stays a WebM, encoded from the frame and copied from a key frame'({ open, drop, page, save, assert, sees, bytes }) {
    await open('/trim-a-video');
    await drop('video-vp9.webm');
    await edges(page);
    await sees('640 × 360');
    await type(page, 'Start', '3');
    await type(page, 'End', '5');
    await sees('The start isn’t on a key frame');
    let out = await save({ timeout: 90_000 });
    assert.equal(out.name, 'video-vp9-trimmed.webm');
    let p = await probe(out.bytes);
    assert.equal(p.format, 'WebM');
    assert.equal(p.video.codec, 'vp9');
    assert.equal(p.audio.codec, 'opus');
    frames(assert, p, 50, 25, 'encoded');
    // VP9 has no B-frames: only the start moves.
    await page.getByRole('button', { name: 'Start at 0:02.00, a key frame: saves in a moment' }).click();
    await sees('On a key frame: copied as it is');
    out = await save();
    p = await probe(out.bytes);
    assert.equal(p.format, 'WebM');
    frames(assert, p, 75, 25, 'copied');
    await copiedFrom(assert, out.bytes, await bytes('video-vp9.webm'), 2);
  },

  async 'an upright phone video: shown upright, saved upright as an MP4'({ open, drop, page, save, assert, sees, shot }) {
    await open('/trim-a-video');
    await drop('video-portrait.mov');
    await edges(page);
    await sees('720 × 1280');
    await sees('MOV · H.264 · AAC');
    await type(page, 'End', '3');
    const out = await save({ timeout: 90_000 });
    assert.equal(out.name, 'video-portrait-trimmed.mp4');
    const p = await probe(out.bytes);
    assert.equal(p.format, 'MP4');
    assert.deepEqual([p.video.width, p.video.height], [720, 1280]);
    assert.equal(p.audio.channels, 1);
    frames(assert, p, 90, 30);
    await shot('portrait', 1280);
    await shot('portrait-phone', 390);
  },

  async 'a video without sound says so, and saves the picture'({ open, drop, page, save, assert, sees }) {
    await open('/trim-a-video');
    await drop('video-silent.mp4');
    await edges(page);
    await sees('This video has no sound.');
    assert.equal(await page.getByRole('switch', { name: 'Leave out the sound' }).count(), 0);
    await type(page, 'End', '2');
    await sees('On a key frame: copied as it is');
    const out = await save();
    const p = await probe(out.bytes);
    assert.equal(p.audio, null);
    assert.deepEqual([p.video.width, p.video.height], [640, 480]);
    frames(assert, p, 60, 30);
  },

  async 'the edges by keys and by the mouse: a frame, a second, dragged'({ open, drop, page, save, assert }) {
    await open('/trim-a-video');
    await drop('video-hd.mp4');
    await edges(page);
    const start = page.getByRole('slider', { name: 'Start of the part kept' });
    await start.focus();
    for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
    assert.equal(await start.getAttribute('aria-valuetext'), '0:00.20', 'five frames at 25 a second');
    await page.keyboard.press('Shift+ArrowRight');
    assert.equal(await start.getAttribute('aria-valuetext'), '0:01.20', 'a second');
    await page.keyboard.press('PageUp');
    assert.equal(await start.getAttribute('aria-valuetext'), '0:02.20');
    for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowLeft');
    assert.equal(await start.getAttribute('aria-valuetext'), '0:02.00');
    assert.equal(await page.getByLabel('Start', { exact: true }).inputValue(), '0:02.00');
    // The playhead rides on the edge moved: the preview shows its frame.
    assert.equal(await value(page, 'Playhead'), '0:02.00');
    // The end edge, dragged to the middle of the strip, from where it was taken.
    const end = page.getByRole('slider', { name: 'End of the part kept' });
    const track = await page.locator('.strip .film').boundingBox();
    const box = await end.boundingBox();
    await page.mouse.move(box.x + 6, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + 6 - track.width / 2, box.y + box.height / 2, { steps: 8 });
    await page.mouse.up();
    const at = seconds(await end.getAttribute('aria-valuetext'));
    near(assert, at, 5, 0.1, 'the end, dragged to the middle');
    assert.ok(Math.abs(at * 25 - Math.round(at * 25)) < 0.01, `on a frame: ${at}`);
    near(assert, seconds(await value(page, 'Playhead')), at - 0.04, 0.001, 'the playhead on the last frame kept');
    const out = await save({ timeout: 90_000 });
    const p = await probe(out.bytes);
    frames(assert, p, Math.round((at - 2) * 25), 25);
  },

  async 'the playhead: a tap or a drag on the strip moves it, not the edges; the frame steps and I and O'({ open, drop, page, assert }) {
    await open('/trim-a-video');
    await drop('video-hd.mp4');
    await edges(page);
    // The preview has its room before the video has loaded: nothing below it moves when it has.
    const box = await page.locator('.plate video').boundingBox();
    await page.waitForFunction(() => document.querySelector('.plate video').readyState >= 1);
    const loaded = await page.locator('.plate video').boundingBox();
    near(assert, box.height, loaded.height, 1, 'the preview’s height before it loaded');
    near(assert, loaded.width / loaded.height, 1280 / 720, 0.01, 'the preview’s shape');
    const start = page.getByLabel('Start', { exact: true });
    const end = page.getByLabel('End', { exact: true });
    // A click on the frames.
    let at = await along(page, 0.3);
    await page.mouse.click(at.x, at.y);
    near(assert, seconds(await value(page, 'Playhead')), 3, 0.1, 'the playhead');
    assert.equal(await start.inputValue(), '0:00.00', 'the start stays');
    assert.equal(await end.inputValue(), '0:10.00', 'the end stays');
    const head = seconds(await value(page, 'Playhead'));
    // The preview shows that frame (in its middle).
    await page.waitForFunction((t) => Math.abs(document.querySelector('.plate video').currentTime - t) < 0.03, head + 0.02);
    // I: the start at the playhead.
    await page.keyboard.press('i');
    assert.equal(seconds(await start.inputValue()), head);
    // Three frames on with the arrow keys, then O: the end after the frame shown.
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
    const later = seconds(await value(page, 'Playhead'));
    near(assert, later, head + 0.12, 0.001, 'three frames on');
    await page.keyboard.press('o');
    near(assert, seconds(await end.inputValue()), later + 0.04, 0.001, 'the end after the frame shown');
    near(assert, seconds(await page.locator('.grid .cell output').nth(1).innerText()), 0.16, 0.001, 'four frames kept');
    // The buttons: a frame on, a second back with Shift.
    await page.getByRole('button', { name: 'On a frame' }).click();
    near(assert, seconds(await value(page, 'Playhead')), later + 0.04, 0.001, 'a frame on');
    await page.getByRole('button', { name: 'Back a frame' }).click({ modifiers: ['Shift'] });
    near(assert, seconds(await value(page, 'Playhead')), later - 0.96, 0.001, 'a second back');
    // Set end by its button, before the start: the start comes along, the part as long as it was.
    await page.getByRole('button', { name: 'Set end' }).click();
    near(assert, seconds(await end.inputValue()), later - 0.92, 0.001, 'the end');
    near(assert, seconds(await start.inputValue()), later - 1.08, 0.001, 'the start, before it');
    // Dragging the grip with the mouse, and dragging on the frames away from the edges.
    // (Hovered first: Playwright waits for the page to stand still and checks the grip takes the press.)
    await page.getByRole('slider', { name: 'Playhead' }).hover();
    const grip = await page.getByRole('slider', { name: 'Playhead' }).boundingBox();
    at = await along(page, 0.8);
    await page.mouse.down();
    await page.mouse.move(at.x, grip.y + grip.height / 2, { steps: 6 });
    await page.mouse.up();
    near(assert, seconds(await value(page, 'Playhead')), 8, 0.1, 'the grip dragged');
    const from = await along(page, 0.6);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + 30, from.y, { steps: 4 });
    await page.mouse.up();
    const strip = await page.locator('.strip .film').boundingBox();
    near(assert, seconds(await value(page, 'Playhead')), ((from.x + 30 - strip.x) / strip.width) * 10, 0.1, 'dragged on the frames');
    near(assert, seconds(await end.inputValue()), later - 0.92, 0.001, 'the end stays');
  },

  async 'a finger: a tap moves the playhead, a sideways drag scrubs, an upward one leaves it to the page; 44 px to take'({ open, drop, page, assert }) {
    await open('/trim-a-video');
    await drop('video-hd.mp4');
    await edges(page);
    const at = await along(page, 0.4);
    await finger(page, [['pointerdown', at.x, at.y], ['pointerup', at.x, at.y]]);
    near(assert, seconds(await value(page, 'Playhead')), 4, 0.1, 'a tap');
    const to = await along(page, 0.7);
    await finger(page, [['pointerdown', at.x, at.y], ['pointermove', at.x + 10, at.y + 1], ['pointermove', to.x, at.y + 2], ['pointerup', to.x, at.y + 2]]);
    near(assert, seconds(await value(page, 'Playhead')), 7, 0.1, 'a sideways drag');
    // Upward, the browser takes it as a scroll and cancels the pointer: nothing moves.
    await finger(page, [['pointerdown', at.x, at.y], ['pointermove', at.x + 2, at.y - 30], ['pointercancel', at.x + 2, at.y - 30]]);
    near(assert, seconds(await value(page, 'Playhead')), 7, 0.1, 'still');
    assert.equal(await page.getByLabel('Start', { exact: true }).inputValue(), '0:00.00');
    assert.equal(await page.getByLabel('End', { exact: true }).inputValue(), '0:10.00');
    // What a finger takes: the edges and the grip 44 px or more each way, the strip pans upward.
    for (const name of ['Start of the part kept', 'End of the part kept', 'Playhead']) {
      const box = await page.getByRole('slider', { name }).boundingBox();
      assert.ok(box.width >= 44 && box.height >= 44, `${name}: ${box.width} × ${box.height}`);
      assert.equal(await page.getByRole('slider', { name }).evaluate((el) => getComputedStyle(el).touchAction), 'none', name);
    }
    assert.equal(await page.locator('.strip .track').evaluate((el) => getComputedStyle(el).touchAction), 'pan-y');
  },

  async 'Play plays from the playhead; inside the cut it stops on its last frame, outside it plays on; Play the cut plays edge to edge'({ open, drop, page, assert, engine }) {
    await open('/trim-a-video');
    await drop('video-vp9.webm');
    await edges(page);
    await type(page, 'Start', '2');
    await type(page, 'End', '3');
    const time = () => page.locator('.plate video').evaluate((v) => v.currentTime);
    const play = page.getByRole('button', { name: 'Play', exact: true });
    const pause = page.getByRole('button', { name: 'Pause', exact: true });
    // Outside the cut: on past its end.
    let at = await along(page, 0.25);
    await page.mouse.click(at.x, at.y);
    await play.click();
    const cant = page.getByText('This browser can’t play it here');
    await Promise.race([pause.waitFor(), cant.waitFor()]);
    if (await cant.count()) {
      assert.equal(engine, 'webkit', 'only WebKit may not play a WebM in the page');
      return;
    }
    await page.waitForFunction(() => document.querySelector('.plate video').currentTime > 3.3, null, { timeout: 8000 });
    // The playhead follows.
    near(assert, seconds(await value(page, 'Playhead')), await time(), 0.3, 'the playhead with the picture');
    await pause.click();
    await play.waitFor();
    // Inside: it stops by itself on the last frame kept.
    at = await along(page, 2.4 / 6);
    await page.mouse.click(at.x, at.y);
    await play.click();
    await pause.waitFor();
    await play.waitFor({ timeout: 5000 });
    assert.equal(await value(page, 'Playhead'), '0:02.96');
    near(assert, await time(), 2.98, 0.03, 'stopped at');
    // Play the cut: from the start edge, to its end.
    await page.getByRole('button', { name: 'Play the cut' }).click();
    await pause.waitFor();
    near(assert, await time(), 2.2, 0.3, 'from the start edge');
    await play.waitFor({ timeout: 5000 });
    assert.equal(await value(page, 'Playhead'), '0:02.96');
  },

  async 'a Fast choice remembered from before changes nothing: the cut is exact'({ open, drop, page, save, assert, sees }) {
    await page.addInitScript(() => localStorage.setItem('fundus:tool:trim', JSON.stringify({ mode: 'fast', mute: false })));
    await open('/trim-a-video');
    await drop('video-hd.mp4');
    await edges(page);
    assert.equal(await page.getByRole('radiogroup', { name: 'Cut' }).count(), 0, 'no Fast and Exact');
    await type(page, 'Start', '3');
    await type(page, 'End', '4');
    await sees('The start isn’t on a key frame');
    const out = await save({ timeout: 90_000 });
    frames(assert, await probe(out.bytes), 25, 25);
    const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('fundus:tool:trim')));
    assert.deepEqual(kept, { mute: false });
  },

  async 'nothing is made until something is cut; leaving out the sound alone makes a silent copy'({ open, drop, page, save, assert, sees, check }) {
    await open('/trim-a-video');
    await drop('video-hd.mp4');
    await edges(page);
    // The whole video with its sound is the video itself: no copy of it (a 1 GB phone video was
    // copied into memory the moment it opened, 2026-11-28).
    await sees('Nothing cut yet');
    await page.waitForTimeout(600);
    assert.equal(await page.getByText(/Cutting…|Encoding…/).count(), 0, 'no copy of the whole video');
    assert.equal(await page.locator('button.save').isDisabled(), true);
    await check('Leave out the sound', true);
    const out = await save();
    const p = await probe(out.bytes);
    assert.equal(p.audio, null);
    frames(assert, p, 250, 25, 'the whole picture');
  },

  async 'a big phone video: a cut goes to the device’s disk, saves from there, and is let go of when replaced or removed'({ open, drop, page, save, assert, sees, bytes }) {
    await open('/trim-a-video');
    await drop('video-big.mov');
    await edges(page);
    await sees('Nothing cut yet');
    await disk(page, [], 'nothing on opening');
    await type(page, 'Start', '2');
    await sees('On a key frame: copied as it is');
    const first = await save({ timeout: 60_000 });
    assert.equal(first.name, 'video-big-trimmed.mp4');
    const p = await probe(first.bytes);
    frames(assert, p, 660, 30, 'from 2 s');
    await copiedFrom(assert, first.bytes, await bytes('video-big.mov'), 2);
    await disk(page, [first.bytes.length], 'the cut, on the disk');
    // Another cut replaces it: the first one's file goes.
    await type(page, 'Start', '4');
    const second = await save({ timeout: 60_000 });
    frames(assert, await probe(second.bytes), 600, 30, 'from 4 s');
    await disk(page, [second.bytes.length], 'only the second');
    await page.getByRole('button', { name: 'Remove: video-big.mov' }).click();
    await disk(page, [], 'removed');
    // Leaving the tool lets go of a result too.
    await drop('video-big.mov');
    await edges(page);
    await type(page, 'End', '20');
    const third = await save({ timeout: 60_000 });
    await disk(page, [third.bytes.length], 'the third');
    await page.keyboard.press('Escape');
    await page.locator('dialog.leave').getByRole('button', { name: 'Leave', exact: true }).click();
    await page.waitForSelector('main[data-tool="trim"]', { state: 'detached' });
    await disk(page, [], 'left');
  },

  async 'Cancel stops the cut and lets go of what it wrote; a changed edge cuts again by itself'({ open, drop, page, save, assert, sees }) {
    await open('/trim-a-video');
    await drop('video-big.mov');
    await edges(page);
    await type(page, 'Start', '2.5');
    await sees('The start isn’t on a key frame');
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await sees('Stopped.');
    await page.waitForTimeout(600);
    assert.equal(await page.getByText(/Encoding…|Cutting…/).count(), 0, 'nothing goes on after Cancel');
    assert.equal(await page.getByRole('alert').count(), 0, 'Cancel is no failure');
    await disk(page, [], 'what it had written');
    // The cut it stopped stays stopped; another one goes ahead without asking (before 2026-11-29 it
    // stayed at "Stopped." whatever was moved, until Cut it was found).
    await type(page, 'End', '6');
    const out = await save({ timeout: 90_000 });
    frames(assert, await probe(out.bytes), 105, 30, 'from 2.5 s to 6 s');
    await type(page, 'End', '20');
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await sees('Stopped.');
    await page.getByRole('button', { name: 'Cut it', exact: true }).click();
    frames(assert, await probe((await save({ timeout: 90_000 })).bytes), 525, 30, 'Cut it goes on');
  },

  async 'not a video: says so, and nothing to save'({ open, drop, page, assert, sees }) {
    await open('/trim-a-video');
    await drop('notes.txt');
    await sees('notes.txt isn’t a video.');
    assert.equal(await page.locator('button.save').count(), 0);
  },

  async 'a video dropped on the home is suggested here, and comes in; names kept the same'({ open, drop, page, save, assert, sees }) {
    await open('/');
    await page.evaluate(() => localStorage.setItem('fundus:shared', JSON.stringify({ names: 'same' })));
    await page.reload();
    await drop('video-hd.mp4');
    await sees('Cut its start and end');
    await sees('A stretch of it as a GIF');
    await sees('smaller still');
    await page.getByRole('link', { name: /Cut its start and end/ }).first().click();
    await page.waitForSelector('main[data-ready]');
    await edges(page);
    await type(page, 'End', '4');
    const out = await save();
    assert.equal(out.name, 'video-hd.mp4');
  },

  async 'the result goes on to the sound tools only when it has sound'({ open, drop, page, check, assert }) {
    const next = page.getByRole('navigation', { name: 'Go on with the result' });
    const sound = next.getByRole('link', { name: /Convert audio|Loudness/ });
    await open('/trim-a-video');
    await drop('video-hd.mp4');
    await edges(page);
    await type(page, 'End', '8');
    await next.getByRole('link', { name: /Convert audio/ }).waitFor();
    // Four places: since F-204 Change the frame rate (2026-12-14) the fourth is its, not Loudness's
    // (the lower article number comes first), so Convert audio stands for the sound tools here.
    await next.getByRole('link', { name: /Change the frame rate/ }).waitFor();
    // Left out, the sound goes: so do its tools.
    await check('Leave out the sound', true);
    await page.waitForFunction(() => {
      const text = document.querySelector('nav[aria-label="Go on with the result"]')?.textContent ?? '';
      return /Shrink a video/.test(text) && /Video to GIF/.test(text) && !/Convert audio|Loudness/.test(text);
    });
    await check('Leave out the sound', false);
    await open('/trim-a-video');
    await drop('video-silent.mp4');
    await edges(page);
    await type(page, 'End', '4');
    await next.getByRole('link', { name: /Shrink a video/ }).waitFor();
    assert.equal(await sound.count(), 0, 'none for a video without sound');
  },

  async 'fits a phone with a long German file name (en)'({ open, page, fitsPhone, save, bytes, sees, shot, assert }) {
    await open('/trim-a-video');
    await dropLong(page, bytes);
    await edges(page);
    await type(page, 'Start', '3');
    await type(page, 'End', '7.5');
    await sees('saves in a moment');
    await fitsPhone();
    await shot('long-phone', 390);
    const out = await save({ timeout: 90_000 });
    // WebKit hands the name over decomposed (an umlaut as u and a combining mark), as macOS keeps it.
    assert.equal(out.name.normalize('NFC'), LONG.replace('.mp4', '-trimmed.mp4'));
    await fitsPhone();
  },

  async 'fits a phone with a long German file name (de)'({ open, page, fitsPhone, save, bytes, sees, shot }) {
    await german(page);
    await open('/trim-a-video');
    await dropLong(page, bytes);
    await edges(page);
    await type(page, 'Anfang', '3');
    await type(page, 'Ende', '7,5');
    await sees('im Nu gespeichert');
    await fitsPhone();
    await shot('long-phone-de', 390);
    await save({ timeout: 90_000 });
    await fitsPhone();
  },
};
