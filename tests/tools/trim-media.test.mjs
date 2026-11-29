// The Video shelf's media layer (src/tools/trim/media.ts) where Node can run it: a video opened one
// at a time, where a result goes, cuts that copy, and Cancel. The videos are made here (VP8 packets
// of made-up bytes in a WebM: a copy never decodes them), so CI needs no sample files. Node has no
// disk for results (no FileSystemFileHandle): everything stays in memory here; the e2e test the disk.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BufferTarget, EncodedPacket, EncodedVideoPacketSource, Output, WebMOutputFormat } from 'mediabunny';
import { DISK_FROM, MEMORY_MAX, Problem, Stale, cut, destination, opener, planFor } from '../../src/tools/trim/media.ts';

/** A WebM of `seconds` at 10 frames a second, a key frame every second. */
async function webm(seconds, name = 'clip.webm') {
  const output = new Output({ format: new WebMOutputFormat(), target: new BufferTarget() });
  const source = new EncodedVideoPacketSource('vp8');
  output.addVideoTrack(source, { frameRate: 10 });
  await output.start();
  for (let i = 0; i < seconds * 10; i++) {
    const meta = i === 0 ? { decoderConfig: { codec: 'vp8', codedWidth: 320, codedHeight: 180 } } : undefined;
    await source.add(new EncodedPacket(new Uint8Array(200).fill(i % 256), i % 10 === 0 ? 'key' : 'delta', i / 10, 0.1), meta);
  }
  await output.finalize();
  return new File([output.target.buffer], name, { type: 'video/webm' });
}

const run = (stale = () => false) => ({ stale, progress: () => {} });

test('a video opens with its length, size and key frames', async () => {
  const v = await opener().open(await webm(5));
  assert.equal(v.duration, 5);
  assert.deepEqual([v.width, v.height], [320, 180]);
  assert.deepEqual(v.keys, [0, 1, 2, 3, 4]);
  assert.equal(v.fps, 10);
  assert.equal(v.container, 'webm');
});

test('a newer pick overtakes one still being read: the older gives null, so it never lands over it', async () => {
  const videos = opener();
  const first = videos.open(await webm(8, 'first.webm'));
  const second = videos.open(await webm(3, 'second.webm'));
  assert.equal(await first, null);
  assert.equal((await second).file.name, 'second.webm');
});

test('Cancel (or Remove) drops what is still being read', async () => {
  const videos = opener();
  const reading = videos.open(await webm(4));
  videos.cancel();
  assert.equal(await reading, null);
  // And the next pick reads as ever.
  assert.equal((await videos.open(await webm(2))).duration, 2);
});

test('something that is no video is a Problem, not a null', async () => {
  await assert.rejects(opener().open(new File(['not a video'], 'notes.webm', { type: 'video/webm' })), (e) => e instanceof Problem && e.code === 'unreadable');
});

test('a small result stays in memory; without a disk a big one does too, up to what memory holds', async () => {
  assert.equal((await destination('mp4', 5e6)).onDisk, false);
  assert.equal((await destination('webm', DISK_FROM * 2)).onDisk, false, 'no disk in Node');
  await assert.rejects(destination('mp4', MEMORY_MAX + 1), (e) => e instanceof Problem && e.code === 'tooBig');
});

test('a cut on key frames copies the part kept, and can be let go of', async () => {
  const v = await opener().open(await webm(6));
  const plan = await planFor(v, { start: 2, end: 4 });
  assert.equal(plan.copies, true);
  const made = await cut(v, plan, false, run());
  assert.equal(made.container, 'webm');
  assert.ok(made.blob.size > 2 * 10 * 200, `${made.blob.size} bytes`);
  const again = await opener().open(new File([made.blob], 'cut.webm', { type: 'video/webm' }));
  assert.ok(Math.abs(again.duration - 2) < 0.11, `${again.duration} s`);
  await made.drop();
});

test('a cut nobody wants any more stops with Stale, and the next one runs (none waits on it for ever)', async () => {
  const v = await opener().open(await webm(6));
  const plan = await planFor(v, { start: 1, end: 5 });
  const gone = cut(v, plan, false, run(() => true));
  const next = cut(v, plan, false, run());
  await assert.rejects(gone, (e) => e instanceof Stale);
  assert.ok((await next).blob.size > 0);
});
