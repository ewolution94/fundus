import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  read,
  lanes,
  write,
  readVlq,
  vlq,
  decodeText,
  encodeText,
  notesOf,
  overlap,
  guessKey,
  keyName,
  camelot,
  noteName,
  secondsAt,
  tickAt,
  barStarts,
  barCount,
  barSpan,
  cut,
  formatBpm,
  safeName,
  isMidiBytes,
  MidiError,
} from '../../src/tools/midi/midi.ts';
import { programName, kitName, drumName, drumKind } from '../../src/tools/midi/gm.ts';
import { smf, song, song0, note, name, tempo, meter, meta, keySig, program, cc, sysex, on, off } from '../fixtures/smf.mjs';

const fails = (bytes, code) => assert.throws(() => read(bytes), (e) => e instanceof MidiError && e.code === code);

test('variable-length quantities both ways', () => {
  for (const n of [0, 1, 127, 128, 255, 8192, 16383, 16384, 2097151, 2097152, 0x0fffffff]) {
    const bytes = new Uint8Array(vlq(n));
    assert.equal(readVlq(bytes, 0)[0], n);
    assert.equal(readVlq(bytes, 0)[1], bytes.length);
  }
  assert.deepEqual(vlq(0x40), [0x40]);
  assert.deepEqual(vlq(0x2000), [0xc0, 0x00]);
  assert.deepEqual(vlq(0x0fffffff), [0xff, 0xff, 0xff, 0x7f]);
});

test('the song: header, tempo, metre, title, the four lanes in order', () => {
  const s = read(song());
  assert.equal(s.format, 1);
  assert.equal(s.ppq, 96);
  assert.equal(s.tracks.length, 5);
  assert.equal(s.title, 'Bootleg Demo');
  assert.equal(s.tempoInFile, true);
  assert.equal(formatBpm(s.tempos[0].bpm), '150');
  assert.deepEqual(s.meters.map((m) => [m.num, m.den]), [[4, 4]]);
  assert.equal(s.splittable, false);
  assert.equal(barCount(s), 8);
  const ls = lanes(s, true);
  assert.deepEqual(ls.map((l) => l.trackName), ['Kick & Hats', 'Bass', 'Chords', 'Lead']);
  assert.deepEqual(ls.map((l) => l.channel), [9, 1, 2, 0]);
  assert.deepEqual(ls.map((l) => l.id), ['t1', 't2', 't3', 't4']);
  assert.deepEqual(ls.map((l) => l.role), ['drums', 'bass', 'chords', 'melody']);
  assert.deepEqual(ls.map((l) => l.program), [25, 38, 89, 81]);
  assert.equal(ls[0].drums, true);
  assert.deepEqual(ls[0].drumKeys.map((d) => d.key), [42, 36, 39]);
  assert.equal(ls[1].notes.length, 32);
  assert.equal(ls[2].sustain, true);
  assert.equal(ls[3].bend, true);
  assert.equal(ls[1].bend, false);
});

test('the names General MIDI gives', () => {
  assert.equal(programName(0), 'Acoustic Grand Piano');
  assert.equal(programName(38), 'Synth Bass 1');
  assert.equal(programName(81), 'Lead 2 (sawtooth)');
  assert.equal(programName(127), 'Gunshot');
  assert.equal(kitName(25), 'TR-808 Kit');
  assert.equal(kitName(3), 'Kit 4');
  assert.equal(drumName(36), 'Bass Drum 1');
  assert.equal(drumName(42), 'Closed Hi-Hat');
  assert.equal(drumName(10), null);
  assert.equal(drumKind(36), 'kick');
  assert.equal(drumKind(39), 'clap');
  assert.equal(drumKind(46), 'open');
  assert.equal(drumKind(49), 'cymbal');
});

test('the key from the notes: F minor, 4A; and from a key signature', () => {
  const s = read(song());
  const k = guessKey(lanes(s, true), s.ppq);
  assert.equal(keyName(k), 'Fm');
  assert.equal(camelot(k), '4A');
  assert.ok(k.fit > 0.6);
  assert.equal(s.keySig, null);
  // The format-0 song is in A minor (Am, F, C, G).
  const z = read(song0());
  assert.equal(keyName(guessKey(lanes(z, true), z.ppq)), 'Am');
  // Key signatures: three flats minor is C minor; two sharps major is D.
  const sig = (sf, minor) => read(smf({ tracks: [[keySig(0, sf, minor), ...note(0, 0, 60, 96)]] })).keySig;
  assert.deepEqual(sig(-3, true), { pc: 0, minor: true });
  assert.deepEqual(sig(2, false), { pc: 2, minor: false });
  assert.deepEqual(sig(0, true), { pc: 9, minor: true });
  assert.equal(camelot({ pc: 0, minor: false }), '8B');
  assert.equal(camelot({ pc: 9, minor: true }), '8A');
  assert.equal(camelot({ pc: 7, minor: false }), '9B');
});

test('a C major scale reads as C major', () => {
  const scale = [60, 62, 64, 65, 67, 69, 71, 72, 67, 64, 60, 48, 55, 60];
  const s = read(smf({ tracks: [scale.flatMap((k, i) => note(i * 96, 0, k, 90))] }));
  assert.equal(keyName(guessKey(lanes(s, false), s.ppq)), 'C');
});

test('format 0: split by channel into three lanes, or one whole', () => {
  const s = read(song0());
  assert.equal(s.format, 0);
  assert.equal(s.splittable, true);
  assert.equal(s.title, 'Bootleg Demo');
  assert.equal(formatBpm(s.tempos[0].bpm), '140');
  const split = lanes(s, true);
  assert.deepEqual(split.map((l) => l.id), ['t0c1', 't0c2', 't0c9']);
  assert.deepEqual(split.map((l) => l.channel), [1, 2, 9]);
  assert.deepEqual(split.map((l) => l.role), ['bass', 'chords', 'drums']);
  assert.deepEqual(split.map((l) => l.program), [38, 89, null]);
  // The song's name isn't a track's.
  assert.deepEqual(split.map((l) => l.trackName), ['', '', '']);
  assert.ok(split.every((l) => l.split));
  const whole = lanes(s, false);
  assert.equal(whole.length, 1);
  assert.equal(whole[0].channel, null);
  assert.equal(whole[0].notes.length, split.reduce((n, l) => n + l.notes.length, 0));
});

test('running status, note-on at velocity 0, and overlapping notes on one key', () => {
  const bytes = smf({
    running: true,
    tracks: [[on(0, 0, 60), on(10, 0, 60), { t: 20, bytes: [0x90, 60, 0] }, on(30, 0, 64), off(40, 0, 60), off(50, 0, 64)]],
  });
  const s = read(bytes);
  const [lane] = lanes(s, true);
  assert.deepEqual(lane.notes.map((n) => [n.tick, n.len, n.key]), [[0, 20, 60], [10, 30, 60], [30, 20, 64]]);
});

test('running status carries across a meta event', () => {
  // 90 3C 64, then a marker, then data bytes alone (3C 00): the note's end.
  const body = [0, 0x90, 60, 100, 10, 0xff, 0x06, 1, 0x41, 10, 60, 0, 0, 0xff, 0x2f, 0];
  const bytes = new Uint8Array([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0, 96, 0x4d, 0x54, 0x72, 0x6b, 0, 0, 0, body.length, ...body]);
  const s = read(bytes);
  assert.equal(s.truncated, false);
  assert.deepEqual(lanes(s, true)[0].notes.map((n) => [n.tick, n.len]), [[0, 20]]);
});

test('a note still sounding at the end runs to its track’s end', () => {
  const s = read(smf({ end: 400, tracks: [[on(0, 0, 60), on(100, 0, 62), off(200, 0, 62)]] }));
  const [lane] = lanes(s, true);
  assert.deepEqual(lane.notes.map((n) => [n.tick, n.len]), [[0, 400], [100, 100]]);
  assert.equal(s.endTick, 400);
});

test('what isn’t a song it can open', () => {
  fails(new TextEncoder().encode('just text, not a song'), 'notMidi');
  fails(new Uint8Array(0), 'notMidi');
  const f2 = smf({ tracks: [note(0, 0, 60, 96)] });
  f2[9] = 2;
  fails(f2, 'format2');
  const smpte = smf({ tracks: [note(0, 0, 60, 96)] });
  smpte[12] = 0xe7;
  smpte[13] = 40;
  fails(smpte, 'smpte');
  fails(smf({ tracks: [[name(0, 'Nothing'), tempo(0, 120)]] }), 'noNotes');
  assert.equal(isMidiBytes(song()), true);
  assert.equal(isMidiBytes(new Uint8Array([1, 2, 3])), false);
});

test('a file cut short is read as far as it goes', () => {
  const full = song();
  const cut = full.slice(0, full.length - 300);
  const s = read(cut);
  assert.equal(s.truncated, true);
  assert.ok(lanes(s, true).length >= 3);
});

test('RIFF MIDI (.rmi) is read from inside', () => {
  const inner = song0();
  const size = 4 + 8 + inner.length;
  const le = (n) => [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >> 24) & 0xff];
  const rmi = new Uint8Array([...'RIFF'].map((c) => c.charCodeAt(0)).concat(le(size), [...'RMIDdata'].map((c) => c.charCodeAt(0)), le(inner.length), [...inner]));
  assert.equal(read(rmi).format, 0);
  assert.equal(lanes(read(rmi), true).length, 3);
});

test('text: UTF-8 when it is, else Windows-1252; written back in Windows-1252 when it fits', () => {
  assert.equal(decodeText(new TextEncoder().encode('Bässe')), 'Bässe');
  assert.equal(decodeText(new Uint8Array([0x42, 0xe4, 0x73, 0x73, 0x65])), 'Bässe');
  assert.equal(decodeText(new Uint8Array([0x93, 0x48, 0x69, 0x94])), '“Hi”');
  assert.equal(decodeText(new Uint8Array([0x4c, 0x65, 0x61, 0x64, 0, 0])), 'Lead');
  assert.deepEqual([...encodeText('Bässe')], [0x42, 0xe4, 0x73, 0x73, 0x65]);
  assert.deepEqual([...encodeText('Lead – €')], [0x4c, 0x65, 0x61, 0x64, 0x20, 0x96, 0x20, 0x80]);
  assert.deepEqual([...encodeText('鼓')], [...new TextEncoder().encode('鼓')]);
  assert.equal(decodeText(encodeText('鼓 Drums')), '鼓 Drums');
});

test('writing: kept lanes, renamed, in order, read back the same', () => {
  const s = read(song());
  const ls = lanes(s, true);
  const out = write(s, [
    { lane: ls[3], name: 'Lead (main)' },
    { lane: ls[1], name: 'Sub Bass' },
  ]);
  const back = read(out);
  assert.equal(back.format, 1);
  assert.equal(back.ppq, 96);
  assert.equal(back.tracks.length, 3);
  assert.equal(back.title, 'Bootleg Demo');
  assert.equal(formatBpm(back.tempos[0].bpm), '150');
  const bl = lanes(back, true);
  assert.deepEqual(bl.map((l) => l.trackName), ['Lead (main)', 'Sub Bass']);
  assert.deepEqual(bl[0].notes, ls[3].notes);
  assert.deepEqual(bl[1].notes, ls[1].notes);
  assert.equal(bl[0].program, 81);
  assert.equal(bl[0].bend, true);
  // The markers stay on the tempo track.
  const markers = back.tracks[0].events.filter((e) => e.status === 0xff && e.meta === 0x06).map((e) => decodeText(e.data));
  assert.deepEqual(markers, ['Intro', 'Drop']);
  // The song still ends where it did.
  assert.equal(back.fileEnd, s.fileEnd);
});

test('writing every lane changes no event', () => {
  const s = read(song());
  const ls = lanes(s, true);
  const back = read(write(s, ls.map((lane) => ({ lane, name: lane.trackName }))));
  const strip = (l) => l.events.map((e) => [e.tick, e.status, e.meta, [...e.data]]);
  lanes(back, true).forEach((l, i) => assert.deepEqual(strip(l), strip(ls[i])));
});

test('format 0 split and written: one track per channel, tempo first, setup kept', () => {
  const s = read(song0());
  const ls = lanes(s, true);
  const back = read(write(s, ls.map((lane, i) => ({ lane, name: ['Bass', 'Pad', 'Drums'][i] }))));
  assert.equal(back.format, 1);
  assert.equal(back.tracks.length, 4);
  assert.equal(back.splittable, false);
  const bl = lanes(back, true);
  assert.deepEqual(bl.map((l) => [l.trackName, l.channel, l.program]), [['Bass', 1, 38], ['Pad', 2, 89], ['Drums', 9, null]]);
  assert.equal(formatBpm(back.tempos[0].bpm), '140');
});

test('setup from a track without notes goes to the lane on its channel', () => {
  const bytes = smf({
    tracks: [
      [tempo(0, 128)],
      [name(0, 'Setup'), program(0, 3, 33), cc(0, 3, 7, 90), cc(0, 4, 7, 80)],
      [name(0, 'Bass'), ...note(0, 3, 40, 96), ...note(96, 3, 43, 96)],
    ],
  });
  const s = read(bytes);
  const [lane] = lanes(s, true);
  assert.equal(lane.program, 33);
  assert.deepEqual(lane.events.slice(0, 2).map((e) => e.status), [0xc3, 0xb3]);
  const back = read(write(s, [{ lane, name: 'Bass' }]));
  assert.equal(lanes(back, true)[0].program, 33);
});

test('SysEx and lyrics in a track without notes go to the tempo track', () => {
  const bytes = smf({
    tracks: [
      [tempo(0, 100), sysex(0, [0x7e, 0x7f, 0x09, 0x01, 0xf7])],
      [name(0, 'Words'), meta(0, 0x05, 'Hel'), meta(96, 0x05, 'lo')],
      [name(0, 'Voice'), ...note(0, 0, 64, 96), ...note(96, 0, 67, 96)],
    ],
  });
  const s = read(bytes);
  const back = read(write(s, lanes(s, true).map((lane) => ({ lane, name: lane.trackName }))));
  const first = back.tracks[0].events;
  assert.ok(first.some((e) => e.status === 0xf0));
  assert.deepEqual(first.filter((e) => e.meta === 0x05).map((e) => decodeText(e.data)), ['Hel', 'lo']);
});

// What a span of the song should hold of a lane's notes: those starting in it, moved to 0, cut at
// its end; one already sounding where it starts, struck again at 0.
const inSpan = (notes, { from, to }) =>
  notes
    .filter((n) => n.tick < to && n.tick + n.len > from)
    .map((n) => ({ ...n, tick: Math.max(0, n.tick - from), len: Math.min(n.tick + n.len, to) - Math.max(n.tick, from) }))
    .sort((a, c) => a.tick - c.tick || a.key - c.key);

test('bars as a span: counted from 1, clamped, null for the whole song', () => {
  const s = read(song());
  const bar = 384;
  // It stops where the end bar starts: 3 to 5 is two bars. With the end bar kept, three.
  assert.deepEqual(barSpan(s, 3, 5), { from: 2 * bar, to: 4 * bar, first: 3, last: 4 });
  assert.deepEqual(barSpan(s, 3, 5, true), { from: 2 * bar, to: 5 * bar, first: 3, last: 5 });
  assert.deepEqual(barSpan(s, 5, null), { from: 4 * bar, to: 8 * bar, first: 5, last: 8 });
  assert.deepEqual(barSpan(s, null, 2), { from: 0, to: bar, first: 1, last: 1 });
  // Never less than a bar.
  assert.deepEqual(barSpan(s, 7, 7), { from: 6 * bar, to: 7 * bar, first: 7, last: 7 });
  assert.deepEqual(barSpan(s, 7, 3), { from: 6 * bar, to: 7 * bar, first: 7, last: 7 });
  assert.deepEqual(barSpan(s, 1, 8), { from: 0, to: 7 * bar, first: 1, last: 7 });
  assert.equal(barSpan(s, 1, 9), null);
  assert.equal(barSpan(s, 1, 8, true), null);
  assert.equal(barSpan(s, 0, 99), null);
  assert.equal(barSpan(s, null, null), null);
});

test('writing bars 3 to 4: every kept lane’s notes there, from 0, with what was set before', () => {
  const s = read(song());
  const ls = lanes(s, true);
  const span = barSpan(s, 3, 5);
  const back = read(write(s, ls.map((lane) => ({ lane, name: lane.trackName })), span));
  assert.equal(back.fileEnd, 2 * 384);
  assert.equal(barCount(back), 2);
  assert.equal(back.title, 'Bootleg Demo');
  assert.equal(formatBpm(back.tempos[0].bpm), '150');
  assert.deepEqual(back.meters.map((m) => [m.tick, m.num, m.den]), [[0, 4, 4]]);
  // The markers belong to their moment: neither is in bars 3 to 4.
  assert.deepEqual(back.tracks[0].events.filter((e) => e.meta === 0x06), []);
  const bl = lanes(back, true);
  assert.deepEqual(bl.map((l) => l.trackName), ['Kick & Hats', 'Bass', 'Chords', 'Lead']);
  bl.forEach((l, i) => assert.deepEqual(l.notes, inSpan(ls[i].notes, span), l.trackName));
  assert.deepEqual(bl.map((l) => l.notes.length), [28, 8, 6, 4]);
  // Programs, the bass's volume and the pad's sustain, set at 0 in the song, hold from the span's 0.
  assert.deepEqual(bl.map((l) => l.program), [25, 38, 89, 81]);
  assert.ok(bl[1].events.some((e) => e.tick === 0 && e.status === 0xb1 && e.data[0] === 7 && e.data[1] === 110));
  assert.equal(bl[2].sustain, true);
  // The chord let go where bar 3 starts isn't struck again.
  assert.ok(bl[2].notes.every((n) => n.len === 384));
});

test('from bar 5 on: the marker there comes along, at 0', () => {
  const s = read(song());
  const ls = lanes(s, true);
  const back = read(write(s, [{ lane: ls[3], name: 'Lead' }], barSpan(s, 5, null)));
  const markers = back.tracks[0].events.filter((e) => e.meta === 0x06).map((e) => [e.tick, decodeText(e.data)]);
  assert.deepEqual(markers, [[0, 'Drop']]);
  assert.equal(back.tracks.length, 2);
  assert.deepEqual(lanes(back, true)[0].notes, inSpan(ls[3].notes, barSpan(s, 5, null)));
});

test('a span: a held note struck again at its start and let go at its end; tempo and SysEx carried', () => {
  const bar = 384;
  const bytes = smf({
    tracks: [
      [tempo(0, 120), meter(0, 4, 4), sysex(0, [0x7e, 0x7f, 0x09, 0x01, 0xf7]), tempo(2 * bar, 90), meta(bar / 2, 0x05, 'gone')],
      [name(0, 'Pad'), program(0, 0, 89), cc(0, 0, 7, 100), cc(bar / 2, 0, 7, 60), ...note(0, 0, 60, 4 * bar), ...note(0, 0, 64, bar), ...note(bar, 0, 67, 2 * bar)],
    ],
  });
  const s = read(bytes);
  const [lane] = lanes(s, true);
  const span = barSpan(s, 2, 4);
  const back = read(write(s, [{ lane, name: 'Pad' }], span));
  assert.deepEqual(back.tempos.map((t) => [t.tick, formatBpm(t.bpm)]), [[0, '120'], [bar, '90']]);
  assert.ok(back.tracks[0].events.some((e) => e.status === 0xf0 && e.tick === 0));
  assert.equal(back.tracks[0].events.filter((e) => e.meta === 0x05).length, 0);
  const [bl] = lanes(back, true);
  // C sounds on from bar 1: struck at 0 and let go at the span's end. E ended where bar 2 starts.
  // G starts with the span and runs past it.
  assert.deepEqual(bl.notes.map((n) => [n.tick, n.key, n.len]), [[0, 60, 2 * bar], [0, 67, 2 * bar]]);
  assert.equal(bl.program, 89);
  // Only the volume last set before the span, once.
  assert.deepEqual(bl.events.filter((e) => e.status === 0xb0).map((e) => [e.tick, e.data[1]]), [[0, 60]]);
});

test('cut() keeps a span that starts at 0 as it was, up to its end', () => {
  const s = read(song());
  const [lane] = lanes(s, true);
  const events = cut(lane.events, { from: 0, to: s.fileEnd + 1 });
  assert.deepEqual(events.map((e) => [e.tick, e.status, [...e.data]]), lane.events.map((e) => [e.tick, e.status, [...e.data]]));
});

test('time: seconds and ticks through tempo changes, bars through a metre change', () => {
  const bytes = smf({
    ppq: 100,
    tracks: [[tempo(0, 120), tempo(400, 60), meter(0, 4, 4), meter(400, 3, 4), ...note(0, 0, 60, 1000)]],
  });
  const s = read(bytes);
  assert.equal(secondsAt(s, 400), 2);
  assert.equal(secondsAt(s, 500), 3);
  assert.equal(tickAt(s, 3), 500);
  assert.equal(tickAt(s, 1), 200);
  // 4/4 then 3/4 at tick 400: bars at 0, 400, 700, 1000.
  assert.deepEqual(barStarts(s), [0, 400, 700, 1000]);
  assert.equal(barCount(s), 3);
});

test('no tempo in the file: 120, and said so', () => {
  const s = read(smf({ tracks: [note(0, 0, 60, 96)] }));
  assert.equal(s.tempoInFile, false);
  assert.equal(s.tempos[0].bpm, 120);
  assert.deepEqual(s.meters.map((m) => [m.num, m.den]), [[4, 4]]);
});

test('note names by where middle C is', () => {
  assert.equal(noteName(60, 4), 'C4');
  assert.equal(noteName(60, 3), 'C3');
  assert.equal(noteName(60, 5), 'C5');
  assert.equal(noteName(0, 3), 'C-2');
  assert.equal(noteName(37, 4), 'C#2');
  assert.equal(noteName(127, 5), 'G10');
});

test('overlap: a melody doesn’t stack, chords do', () => {
  const mel = notesOf([on(0, 0, 60), off(96, 0, 60), on(96, 0, 62), off(192, 0, 62)].map((e, i) => ({ tick: e.t, status: e.bytes[0], meta: -1, data: new Uint8Array(e.bytes.slice(1)), seq: i })), 192);
  assert.equal(overlap(mel), 0);
  const chord = [60, 64, 67].flatMap((k) => [on(0, 0, k), off(96, 0, k)]).map((e, i) => ({ tick: e.t, status: e.bytes[0], meta: -1, data: new Uint8Array(e.bytes.slice(1)), seq: i }));
  assert.equal(overlap(notesOf(chord, 96)), 1);
});

test('safe file names from track names', () => {
  assert.equal(safeName('Kick / Hats: "main"'), 'Kick Hats main');
  assert.equal(safeName('   '), 'track');
  assert.equal(safeName('Bässe'), 'Bässe');
});
