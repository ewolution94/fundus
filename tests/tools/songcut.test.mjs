import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  barLineAt, barSec, countOf, fitFades, formatPlace, gainAt, lineFrom, moveEdge, panTo, parsePlace, putEdge, regrid, resnap, ruler, samplesOf, snapTo, zoomBy, zoomed,
} from '../../src/tools/songcut/songcut.ts';
import { BARS, barsAt, spectrum } from '../../src/tools/songcut/spectrum.ts';

// 120 BPM in four: a beat is half a second, a bar two; the first bar line a quarter of a second in.
const G = { bpm: 120, offset: 0.25, beats: 4 };
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a}, expected ${b}`);

test('an edge sits on the nearest bar or beat, or on the song’s own start and end', () => {
  near(snapTo(4.4, G, 'bar', 60), 4.25);
  near(snapTo(4.6, G, 'beat', 60), 4.75);
  assert.equal(snapTo(0.05, G, 'bar', 60), 0);
  assert.equal(snapTo(59.9, G, 'bar', 60), 60);
  assert.equal(snapTo(-3, G, 'beat', 60), 0);
  near(snapTo(4.4321, G, 'time', 60), 4.432);
});

test('a step goes to the next line, from a line or between two', () => {
  near(lineFrom(4.25, 1, G, 'bar', 60), 6.25);
  near(lineFrom(4.3, -1, G, 'bar', 60), 4.25);
  near(lineFrom(4.25, -1, G, 'beat', 60), 3.75);
  assert.equal(lineFrom(0.1, -1, G, 'bar', 60), 0);
  assert.equal(lineFrom(59, 1, G, 'bar', 60), 60);
});

test('an edge never passes the other: it stops a bar short of it', () => {
  const span = { start: 4.25, end: 12.25 };
  assert.deepEqual(moveEdge(span, 'start', 30, 60, G, 'bar'), { start: 10.25, end: 12.25 });
  assert.deepEqual(moveEdge(span, 'end', 1, 60, G, 'bar'), { start: 4.25, end: 6.25 });
  assert.deepEqual(moveEdge(span, 'end', NaN, 60, G, 'bar'), span);
});

test('an edge set at a playhead beyond the other takes that one along, the part as long as it was', () => {
  const span = { start: 4.25, end: 12.25 };
  assert.deepEqual(putEdge(span, 'start', 20.3, 60, G, 'bar'), { start: 20.25, end: 28.25 });
  assert.deepEqual(putEdge(span, 'end', 2.2, 60, G, 'bar'), { start: 0, end: 2.25 });
  assert.deepEqual(putEdge(span, 'start', 6.3, 60, G, 'bar'), { start: 6.25, end: 12.25 });
});

test('a range stops at its end bar: from bar 9 to bar 13 is four bars, or five with bar 13', () => {
  const start = parsePlace('9', G, 'start');
  const end = parsePlace('13', G, 'end');
  near(start, 0.25 + 16);
  near(end, 0.25 + 24);
  assert.equal(countOf({ start, end }, G, 'bar'), 4);
  assert.equal(formatPlace(start, G, 'bar', 'start'), '9');
  assert.equal(formatPlace(end, G, 'bar', 'end'), '13');
  assert.equal(formatPlace(end, G, 'beat', 'end'), '13.1');
  near(parsePlace('13', G, 'end', true), 0.25 + 26);
  // The same moment, called by the last bar or beat kept.
  assert.equal(formatPlace(end, G, 'bar', 'end', true), '12');
  assert.equal(formatPlace(end, G, 'beat', 'end', true), '12.4');
  assert.equal(formatPlace(start, G, 'bar', 'start', true), '9', 'the start is the same either way');
});

test('beats read back as they were typed, with a dot or a comma', () => {
  for (const text of ['1.1', '3.4', '17.2']) for (const edge of ['start', 'end']) for (const last of [false, true]) assert.equal(formatPlace(parsePlace(text, G, edge, last), G, 'beat', edge, last), text);
  near(parsePlace('9,3', G, 'start'), parsePlace('9.3', G, 'start'));
  near(parsePlace('1:05', G, 'start'), 65);
  for (const text of ['9.5', '9.0', 'x', '', '-3']) assert.ok(Number.isNaN(parsePlace(text, G, 'start')), text);
});

test('the grid: a bar line put at a moment, another tempo or metre around bar 1', () => {
  near(barLineAt(G, 7).offset, 1);
  near(barLineAt(G, 6.25).offset, 0.25);
  const slow = regrid(G, { bpm: 60 });
  near(slow.offset, 0.25);
  near(barSec(slow), 4);
  near(barSec(regrid(G, { beats: 3 })), 1.5);
});

test('put on the bars, the whole song stays whole and a part keeps some length', () => {
  assert.deepEqual(resnap({ start: 0, end: 60 }, 60, G, 'bar'), { start: 0, end: 60 });
  assert.deepEqual(resnap({ start: 4, end: 9 }, 60, G, 'bar'), { start: 4.25, end: 8.25 });
  assert.deepEqual(resnap({ start: 4.2, end: 4.4 }, 60, G, 'bar'), { start: 4.25, end: 6.25 });
  assert.deepEqual(resnap({ start: 4.2, end: 4.4 }, 60, G, 'time'), { start: 4.2, end: 4.4 });
});

test('zooming keeps the moment under the pointer where it is, and stops at two seconds and the whole song', () => {
  const v = zoomBy({ start: 0, end: 60 }, 2, 15, 60);
  near(v.end - v.start, 30);
  near((15 - v.start) / 30, 0.25);
  near(zoomBy(v, 1000, 15, 60).end - zoomBy(v, 1000, 15, 60).start, 2);
  assert.ok(!zoomed(zoomBy(v, 0.001, 15, 60), 60));
  assert.deepEqual(panTo(10, 100, 60), { start: 50, end: 60 });
});

test('the ruler’s numbers have room, on seconds and on bars', () => {
  for (const [secs, width] of [[2, 340], [20, 340], [240, 340], [3600, 700]]) {
    for (const step of ['time', 'beat', 'bar']) {
      const r = ruler({ start: 0, end: secs }, width, G, step);
      assert.ok((r.label / secs) * width >= 44, `${step} over ${secs} s`);
      near(r.label / r.every, Math.round(r.label / r.every));
    }
  }
});

test('fades: never longer together than the part, and in the samples', () => {
  assert.deepEqual(fitFades({ in: 5, out: 10 }, 6), { in: 2, out: 4 });
  near(gainAt(1, 10, { in: 2, out: 0 }), 0.5);
  near(gainAt(9, 10, { in: 2, out: 4 }), 0.25);
  const song = [new Float32Array(1000).fill(1)];
  const [cut] = samplesOf(song, { start: 2, end: 8 }, { in: 1, out: 2 }, 100);
  assert.equal(cut.length, 600);
  assert.equal(cut[0], 0);
  near(cut[50], 0.5);
  assert.equal(cut[300], 1);
  near(cut[500], 0.495, 0.006);
  assert.equal(cut[599], 0);
  assert.equal(song[0][200], 1);
});

test('the bars: a low tone moves a low bar, a high tone a high one, silence none', () => {
  const rate = 44100;
  const tone = (hz) => Float32Array.from({ length: rate }, (_, i) => 0.5 * Math.sin((2 * Math.PI * hz * i) / rate));
  const loudest = (s) => [...barsAt(s, 0.5)].reduce((best, v, i, a) => (v > a[best] ? i : best), 0);
  const [low, high] = [spectrum(tone(100), rate), spectrum(tone(6000), rate)];
  assert.ok(loudest(low) < 8, String(loudest(low)));
  assert.ok(loudest(high) > 22, String(loudest(high)));
  assert.ok(barsAt(spectrum(new Float32Array(rate), rate), 0.5).every((v) => v === 0));
  assert.equal(barsAt(low, 99).length, BARS);
});
