// A small Standard MIDI File builder for the tests and the sample files, written apart from the
// tool's own writer so the reader is never checked against itself. Events carry absolute ticks;
// `running` writes channel messages with running status, as many files do.

const vlq = (n) => {
  let v = n;
  const out = [v & 0x7f];
  while ((v >>= 7)) out.unshift((v & 0x7f) | 0x80);
  return out;
};
const latin1 = (s) => [...s].map((c) => c.charCodeAt(0) & 0xff);

export const on = (t, ch, key, vel = 100) => ({ t, bytes: [0x90 | ch, key, vel] });
export const off = (t, ch, key, vel = 0x40) => ({ t, bytes: [0x80 | ch, key, vel] });
export const program = (t, ch, p) => ({ t, bytes: [0xc0 | ch, p] });
export const cc = (t, ch, n, v) => ({ t, bytes: [0xb0 | ch, n, v] });
export const bend = (t, ch, lsb, msb) => ({ t, bytes: [0xe0 | ch, lsb, msb] });
export const meta = (t, type, data) => {
  const bytes = typeof data === 'string' ? latin1(data) : [...data];
  return { t, bytes: [0xff, type, ...vlq(bytes.length), ...bytes] };
};
export const name = (t, s) => meta(t, 0x03, s);
export const tempo = (t, bpm) => {
  const us = Math.round(60e6 / bpm);
  return meta(t, 0x51, [us >> 16, (us >> 8) & 0xff, us & 0xff]);
};
export const meter = (t, num, den) => meta(t, 0x58, [num, Math.log2(den), 24, 8]);
export const keySig = (t, sf, minor) => meta(t, 0x59, [sf & 0xff, minor ? 1 : 0]);
export const sysex = (t, bytes) => ({ t, bytes: [0xf0, ...vlq(bytes.length), ...bytes] });

/** A note: on at `t`, off `len` ticks later. */
export const note = (t, ch, key, len, vel = 100) => [on(t, ch, key, vel), off(t + len, ch, key)];

/** The bytes of a file: `tracks` is a list of event lists (absolute ticks, any order kept stable). */
export function smf({ format = 1, ppq = 96, tracks, running = false, end = null }) {
  const out = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, format, 0, tracks.length, ppq >> 8, ppq & 0xff];
  for (const events of tracks) {
    const sorted = events.flat().map((e, i) => ({ ...e, i })).sort((a, b) => a.t - b.t || a.i - b.i);
    const body = [];
    let last = 0;
    let status = 0;
    for (const e of sorted) {
      body.push(...vlq(e.t - last));
      last = e.t;
      const s = e.bytes[0];
      if (running && s < 0xf0 && s === status) body.push(...e.bytes.slice(1));
      else body.push(...e.bytes);
      if (s < 0xf0) status = s;
    }
    const stop = end ?? last;
    body.push(...vlq(Math.max(0, stop - last)), 0xff, 0x2f, 0);
    out.push(0x4d, 0x54, 0x72, 0x6b, (body.length >>> 24) & 0xff, (body.length >>> 16) & 0xff, (body.length >>> 8) & 0xff, body.length & 0xff, ...body);
  }
  return new Uint8Array(out);
}

/** A song to try the tool on: 150 BPM, 4/4, F minor, eight bars; a tempo track and four parts. */
export function song({ ppq = 96 } = {}) {
  const bar = ppq * 4;
  const kick = [];
  const bass = [];
  const chords = [];
  const lead = [];
  // F minor: Fm, D♭, A♭, E♭, twice.
  const roots = [41, 37, 44, 39];
  const triads = [[53, 56, 60], [49, 53, 56], [56, 60, 63], [51, 55, 58]];
  for (let b = 0; b < 8; b++) {
    for (let q = 0; q < 4; q++) kick.push(note(b * bar + q * ppq, 9, 36, ppq / 4, 120));
    kick.push(note(b * bar + ppq, 9, 39, ppq / 4, 90), note(b * bar + 3 * ppq, 9, 39, ppq / 4, 90));
    for (let e = 0; e < 8; e++) kick.push(note(b * bar + e * (ppq / 2), 9, 42, ppq / 8, 70));
    const r = roots[b % 4];
    for (let q = 0; q < 4; q++) bass.push(note(b * bar + q * ppq + ppq / 2, 1, r, ppq / 2, 100));
    for (const k of triads[b % 4]) chords.push(note(b * bar, 2, k, bar, 80));
  }
  const melody = [65, 68, 72, 70, 68, 67, 65, 63, 65, 68, 72, 75, 77, 75, 72, 68];
  melody.forEach((k, i) => lead.push(note(i * (bar / 2) + (i % 2 ? ppq : 0), 0, k, ppq, 100)));
  return smf({
    ppq,
    tracks: [
      [name(0, 'Bootleg Demo'), tempo(0, 150), meter(0, 4, 4), meta(0, 0x06, 'Intro'), meta(4 * bar, 0x06, 'Drop')],
      [name(0, 'Kick & Hats'), program(0, 9, 25), ...kick],
      [name(0, 'Bass'), program(0, 1, 38), cc(0, 1, 7, 110), ...bass],
      [name(0, 'Chords'), program(0, 2, 89), cc(0, 2, 64, 127), cc(8 * bar - 1, 2, 64, 0), ...chords],
      [name(0, 'Lead'), program(0, 0, 81), bend(ppq, 0, 0, 80), bend(ppq * 2, 0, 0, 64), ...lead],
    ],
  });
}

/** The same music in format 0: one track, one channel per part, named after the song. */
export function song0({ ppq = 96 } = {}) {
  const bar = ppq * 4;
  const events = [name(0, 'Bootleg Demo'), tempo(0, 140), meter(0, 4, 4), program(0, 1, 38), program(0, 2, 89)];
  const roots = [45, 41, 36, 43];
  const triads = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
  for (let b = 0; b < 4; b++) {
    for (let q = 0; q < 4; q++) events.push(...note(b * bar + q * ppq, 9, 36, ppq / 4, 120));
    events.push(...note(b * bar, 1, roots[b], bar / 2), ...note(b * bar + bar / 2, 1, roots[b], bar / 2));
    for (const k of triads[b]) events.push(...note(b * bar, 2, k, bar, 80));
  }
  return smf({ format: 0, ppq, tracks: [events], running: true });
}
