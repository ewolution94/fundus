// F-303 MIDI tracks: a Standard MIDI File read and written by hand, so every event nobody changes
// goes out as it came in (controllers, pitch bend, SysEx, lyrics). No DOM: tested in node.
//
// Reading keeps each track's events as they are (absolute ticks, status, bytes). The lanes are what
// the page shows: one per track with notes, or one per channel of such a track when it's split (a
// format-0 file holds every instrument in one track). Writing makes a format-1 file: a tempo track
// gathered from every track, then one track per kept lane.

export type Problem = 'notMidi' | 'format2' | 'smpte' | 'noNotes';

export class MidiError extends Error {
  code: Problem;
  constructor(code: Problem) {
    super(code);
    this.code = code;
  }
}

/** One event: its absolute tick, its status byte (0x80–0xEF a channel message, 0xF0 or 0xF7 SysEx,
 *  0xFF a meta event, whose type is `meta`), and its bytes after the status (and, for meta and
 *  SysEx, after the length). `seq` is its place in the file, for stable order. */
export interface Ev {
  tick: number;
  status: number;
  meta: number;
  data: Uint8Array;
  seq: number;
}

export interface Track {
  events: Ev[];
  /** The tick of its End of Track (or of its last event when it has none). */
  end: number;
}

export interface Note {
  tick: number;
  len: number;
  key: number;
  vel: number;
}

export type Role = 'drums' | 'bass' | 'chords' | 'melody';

export interface Lane {
  /** `t3` for a whole track, `t3c9` for channel 10 of track 3. */
  id: string;
  track: number;
  /** The channel (0–15) when the lane holds one, else null. */
  channel: number | null;
  /** Split from a track that holds several channels. */
  split: boolean;
  /** The track's name in the file, '' when it has none (or when it names the song). */
  trackName: string;
  /** Its Instrument Name meta event, if any. */
  instrument: string;
  /** The first program change for its channel, or null. */
  program: number | null;
  drums: boolean;
  notes: Note[];
  low: number;
  high: number;
  role: Role;
  /** Drum sounds by how often they're hit, for a drum lane. */
  drumKeys: { key: number; count: number }[];
  bend: boolean;
  sustain: boolean;
  /** Its events, for writing: its channel's own, plus its track's own meta events when it's the
   *  track's first lane, plus setup (program, controllers) from tracks without notes. */
  events: Ev[];
  end: number;
}

export interface Tempo {
  tick: number;
  /** Microseconds per quarter note. */
  us: number;
  bpm: number;
}

export interface Meter {
  tick: number;
  num: number;
  den: number;
}

export interface Key {
  /** Pitch class of the tonic, C = 0. */
  pc: number;
  minor: boolean;
}

export interface Song {
  format: number;
  /** Ticks per quarter note. */
  ppq: number;
  tracks: Track[];
  /** The song's name (the first track's name in format 1 when that track has no notes, the only
   *  track's name in format 0). */
  title: string;
  /** Which track's name is the title, or -1. */
  titleTrack: number;
  tempos: Tempo[];
  /** False when the file has no tempo: 120 BPM, as every DAW assumes. */
  tempoInFile: boolean;
  meters: Meter[];
  /** The file's key signature, if it has one. */
  keySig: Key | null;
  /** The last note's end, or the last track's end when there are no notes. */
  endTick: number;
  /** Where the file ends (the longest track). */
  fileEnd: number;
  /** Some track holds notes on more than one channel. */
  splittable: boolean;
  /** The file ended inside a track; what was there is read. */
  truncated: boolean;
  /** Notes in all, in every track. */
  noteCount: number;
}

// ── Bytes ─────────────────────────────────────────────────────────────────────────────

const ascii = (b: Uint8Array, at: number, n = 4) => String.fromCharCode(...b.subarray(at, at + n));
const be32 = (b: Uint8Array, at: number) => ((b[at] << 24) | (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]) >>> 0;
const be16 = (b: Uint8Array, at: number) => (b[at] << 8) | b[at + 1];
const le32 = (b: Uint8Array, at: number) => (b[at] | (b[at + 1] << 8) | (b[at + 2] << 16) | (b[at + 3] << 24)) >>> 0;

/** A variable-length quantity: its value and where the next byte is (at most four bytes). */
export function readVlq(b: Uint8Array, at: number): [number, number] {
  let v = 0;
  for (let i = 0; i < 4; i++) {
    if (at >= b.length) return [v, at];
    const x = b[at++];
    v = v * 128 + (x & 0x7f);
    if (!(x & 0x80)) break;
  }
  return [v, at];
}

export function vlq(n: number): number[] {
  let v = Math.max(0, Math.floor(n)) & 0x0fffffff;
  const out = [v & 0x7f];
  while ((v >>= 7)) out.unshift((v & 0x7f) | 0x80);
  return out;
}

/** The SMF inside the bytes: as it is, inside a RIFF RMID, or after a header some Macs add. */
function unwrap(b: Uint8Array): Uint8Array | null {
  if (b.length >= 12 && ascii(b, 0) === 'RIFF' && ascii(b, 8) === 'RMID') {
    let p = 12;
    while (p + 8 <= b.length) {
      const id = ascii(b, p);
      const n = le32(b, p + 4);
      if (id === 'data') return b.subarray(p + 8, Math.min(b.length, p + 8 + n));
      p += 8 + n + (n & 1);
    }
    return null;
  }
  for (let p = 0; p + 4 <= Math.min(b.length, 512); p++) if (b[p] === 0x4d && ascii(b, p) === 'MThd') return b.subarray(p);
  return null;
}

/** Whether the bytes are a MIDI file (an SMF, or an SMF inside RIFF). */
export const isMidiBytes = (b: Uint8Array) => unwrap(b) !== null;

// ── Text ──────────────────────────────────────────────────────────────────────────────

const CP1252_HIGH = [0x20ac, -1, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030, 0x0160, 0x2039, 0x0152, -1, 0x017d, -1, -1, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014, 0x02dc, 0x2122, 0x0161, 0x203a, 0x0153, -1, 0x017e, 0x0178];

/** A meta event's text: UTF-8 when the bytes are valid UTF-8, else Windows-1252. Control
 *  characters and trailing NULs go. */
export function decodeText(bytes: Uint8Array): string {
  let s: string;
  try {
    s = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    s = [...bytes].map((x) => (x >= 0x80 && x < 0xa0 && CP1252_HIGH[x - 0x80] > 0 ? String.fromCharCode(CP1252_HIGH[x - 0x80]) : String.fromCharCode(x))).join('');
  }
  // eslint-disable-next-line no-control-regex
  return s.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
}

/** A name for a meta event: Windows-1252 when every letter fits (what most DAWs read), else UTF-8. */
export function encodeText(s: string): Uint8Array {
  const out: number[] = [];
  for (const ch of s) {
    const cp = ch.codePointAt(0)!;
    if (cp < 0x80 || (cp >= 0xa0 && cp <= 0xff)) out.push(cp);
    else {
      const i = CP1252_HIGH.indexOf(cp);
      if (i < 0) return new TextEncoder().encode(s);
      out.push(0x80 + i);
    }
  }
  return new Uint8Array(out);
}

// ── Reading ───────────────────────────────────────────────────────────────────────────

function readTrack(b: Uint8Array, start: number, stop: number, seq: { n: number }): { track: Track; cut: boolean } {
  const events: Ev[] = [];
  let p = start;
  let tick = 0;
  let running = 0;
  let end = -1;
  let cut = false;
  while (p < stop) {
    const [delta, p1] = readVlq(b, p);
    p = p1;
    tick += delta;
    if (p >= stop) {
      cut = true;
      break;
    }
    let status = b[p];
    if (status < 0x80) {
      if (!running) {
        cut = true;
        break;
      }
      status = running;
    } else p++;
    if (status < 0xf0) {
      running = status;
      const n = (status & 0xf0) === 0xc0 || (status & 0xf0) === 0xd0 ? 1 : 2;
      if (p + n > stop) {
        cut = true;
        break;
      }
      events.push({ tick, status, meta: -1, data: b.slice(p, p + n), seq: seq.n++ });
      p += n;
    } else if (status === 0xff) {
      // Running status carries across meta and SysEx events here: the standard says they cancel
      // it, but files that rely on it are common, and reading them costs nothing.
      if (p >= stop) {
        cut = true;
        break;
      }
      const type = b[p++];
      const [len, p2] = readVlq(b, p);
      p = p2;
      if (p + len > stop) {
        cut = true;
        break;
      }
      if (type === 0x2f) {
        end = tick;
        break;
      }
      events.push({ tick, status, meta: type, data: b.slice(p, p + len), seq: seq.n++ });
      p += len;
    } else if (status === 0xf0 || status === 0xf7) {
      const [len, p2] = readVlq(b, p);
      p = p2;
      if (p + len > stop) {
        cut = true;
        break;
      }
      events.push({ tick, status, meta: -1, data: b.slice(p, p + len), seq: seq.n++ });
      p += len;
    } else {
      // A system common or real-time byte has no place in a file: stop reading this track there.
      cut = true;
      break;
    }
  }
  if (end < 0) end = tick;
  return { track: { events, end }, cut };
}

const isNoteOn = (e: Ev) => (e.status & 0xf0) === 0x90 && e.data[1] > 0;
const isNoteOff = (e: Ev) => (e.status & 0xf0) === 0x80 || ((e.status & 0xf0) === 0x90 && e.data[1] === 0);
const isChannel = (e: Ev) => e.status >= 0x80 && e.status < 0xf0;
const channelOf = (e: Ev) => e.status & 0x0f;

/** A file's bytes as a song. Throws a MidiError: not MIDI, format 2, SMPTE timing, no notes. */
export function read(bytes: Uint8Array): Song {
  const b = unwrap(bytes);
  if (!b || b.length < 14) throw new MidiError('notMidi');
  const headLen = be32(b, 4);
  const format = be16(b, 8);
  const division = be16(b, 12);
  if (format > 2) throw new MidiError('notMidi');
  if (format === 2) throw new MidiError('format2');
  if (division & 0x8000) throw new MidiError('smpte');
  const ppq = division || 96;

  const tracks: Track[] = [];
  const seq = { n: 0 };
  let truncated = false;
  let p = 8 + headLen;
  while (p + 8 <= b.length) {
    const id = ascii(b, p);
    const len = be32(b, p + 4);
    const start = p + 8;
    const stop = Math.min(b.length, start + len);
    if (start + len > b.length) truncated = true;
    if (id === 'MTrk') {
      const { track, cut } = readTrack(b, start, stop, seq);
      tracks.push(track);
      if (cut) truncated = true;
    }
    p = start + len;
  }
  if (!tracks.length) throw new MidiError('notMidi');

  // Notes per track and channel, to find the tracks with notes and the ones holding several.
  const channelsWithNotes = tracks.map((t) => new Set(t.events.filter(isNoteOn).map(channelOf)));
  const noteCount = tracks.reduce((n, t) => n + t.events.filter(isNoteOn).length, 0);
  if (!noteCount) throw new MidiError('noNotes');

  const nameOf = (t: Track) => {
    const e = t.events.find((x) => x.status === 0xff && x.meta === 0x03 && x.tick === 0) ?? t.events.find((x) => x.status === 0xff && x.meta === 0x03);
    return e ? decodeText(e.data) : '';
  };
  // Format 0's one track, or format 1's first when it holds no notes, names the song.
  const titleTrack = format === 0 || channelsWithNotes[0].size === 0 ? 0 : -1;
  const title = titleTrack >= 0 ? nameOf(tracks[0]) : '';

  const all = tracks.flatMap((t) => t.events);
  const metas = (type: number) => all.filter((e) => e.status === 0xff && e.meta === type).sort((a, c) => a.tick - c.tick || a.seq - c.seq);

  const tempos: Tempo[] = [];
  for (const e of metas(0x51)) {
    if (e.data.length < 3) continue;
    const us = (e.data[0] << 16) | (e.data[1] << 8) | e.data[2];
    if (!us) continue;
    const t = { tick: e.tick, us, bpm: 60e6 / us };
    if (tempos.length && tempos[tempos.length - 1].tick === e.tick) tempos[tempos.length - 1] = t;
    else tempos.push(t);
  }
  const tempoInFile = tempos.length > 0;
  if (!tempos.length || tempos[0].tick > 0) tempos.unshift({ tick: 0, us: 500000, bpm: 120 });

  const meters: Meter[] = [];
  for (const e of metas(0x58)) {
    if (e.data.length < 2 || e.data[0] < 1 || e.data[1] > 6) continue;
    const m = { tick: e.tick, num: e.data[0], den: 2 ** e.data[1] };
    if (meters.length && meters[meters.length - 1].tick === e.tick) meters[meters.length - 1] = m;
    else meters.push(m);
  }
  if (!meters.length || meters[0].tick > 0) meters.unshift({ tick: 0, num: 4, den: 4 });

  const ks = metas(0x59)[0];
  let keySig: Key | null = null;
  if (ks && ks.data.length >= 2) {
    const sf = ks.data[0] > 127 ? ks.data[0] - 256 : ks.data[0];
    const minor = ks.data[1] === 1;
    if (sf >= -7 && sf <= 7) keySig = { pc: mod(sf * 7 + (minor ? 9 : 0), 12), minor };
  }

  const fileEnd = Math.max(...tracks.map((t) => t.end));
  let endTick = 0;
  for (const t of tracks) {
    const open = new Map<number, number>();
    for (const e of t.events) {
      if (!isChannel(e)) continue;
      const k = channelOf(e) * 128 + e.data[0];
      if (isNoteOn(e)) open.set(k, (open.get(k) ?? 0) + 1);
      else if (isNoteOff(e) && open.get(k)) {
        open.set(k, open.get(k)! - 1);
        endTick = Math.max(endTick, e.tick);
      }
      if (isNoteOn(e)) endTick = Math.max(endTick, e.tick);
    }
    if ([...open.values()].some((n) => n > 0)) endTick = Math.max(endTick, t.end);
  }

  return {
    format,
    ppq,
    tracks,
    title,
    titleTrack,
    tempos,
    tempoInFile,
    meters,
    keySig,
    endTick: endTick || fileEnd,
    fileEnd,
    splittable: channelsWithNotes.some((s) => s.size > 1),
    truncated,
    noteCount,
  };
}

// ── Lanes ─────────────────────────────────────────────────────────────────────────────

/** Meta events that belong to the whole song, gathered into the tempo track. */
const GLOBAL_META = new Set([0x02, 0x06, 0x07, 0x51, 0x54, 0x58, 0x59]);
/** Meta events nobody needs once the tracks are rebuilt: sequence number, channel prefix, port. */
const DROPPED_META = new Set([0x00, 0x20, 0x21]);

/** Notes from a lane's events: a note-on paired with the next note-off of the same key (first in,
 *  first out); a note still sounding at the end runs to its track's end. */
export function notesOf(events: Ev[], end: number): Note[] {
  const open = new Map<number, { tick: number; vel: number }[]>();
  const notes: Note[] = [];
  for (const e of events) {
    if (!isChannel(e)) continue;
    const k = channelOf(e) * 128 + e.data[0];
    if (isNoteOn(e)) {
      if (!open.has(k)) open.set(k, []);
      open.get(k)!.push({ tick: e.tick, vel: e.data[1] });
    } else if (isNoteOff(e)) {
      const on = open.get(k)?.shift();
      if (on) notes.push({ tick: on.tick, len: e.tick - on.tick, key: e.data[0], vel: on.vel });
    }
  }
  for (const [k, list] of open) for (const on of list) notes.push({ tick: on.tick, len: Math.max(0, end - on.tick), key: k % 128, vel: on.vel });
  return notes.sort((a, c) => a.tick - c.tick || a.key - c.key);
}

/** How much of the time a lane sounds it sounds two notes or more (0–1). */
export function overlap(notes: Note[]): number {
  const edges: [number, number][] = [];
  for (const n of notes) if (n.len > 0) edges.push([n.tick, 1], [n.tick + n.len, -1]);
  edges.sort((a, c) => a[0] - c[0] || a[1] - c[1]);
  let count = 0;
  let last = 0;
  let any = 0;
  let more = 0;
  for (const [t, d] of edges) {
    if (count >= 1) any += t - last;
    if (count >= 2) more += t - last;
    count += d;
    last = t;
  }
  return any ? more / any : 0;
}

/** A guess at a lane's part from its notes: drums on channel 10, chords when notes mostly stack,
 *  bass when low, melody otherwise. */
export function roleOf(notes: Note[], drums: boolean, ppq: number): Role {
  if (drums) return 'drums';
  const keys = notes.map((n) => n.key).sort((a, c) => a - c);
  const median = keys[Math.floor(keys.length / 2)] ?? 60;
  const stacked = overlap(notes.filter((n) => n.len >= ppq / 8));
  if (median < 50 && stacked < 0.6) return 'bass';
  if (stacked >= 0.45) return 'chords';
  return median < 50 ? 'bass' : 'melody';
}

/**
 * The lanes of a song: one per track with notes, or with `split`, one per channel of a track that
 * holds several. Lanes keep the file's order (by track, then channel).
 */
export function lanes(song: Song, split: boolean): Lane[] {
  const out: Lane[] = [];
  const setup: Ev[] = [];
  const firstOfTrack = new Map<number, Lane>();

  song.tracks.forEach((t, ti) => {
    const chans = [...new Set(t.events.filter(isNoteOn).map(channelOf))].sort((a, c) => a - c);
    if (!chans.length) {
      // No notes: its program changes and controllers set up channels whose notes are elsewhere.
      for (const e of t.events) if (isChannel(e) && !isNoteOn(e) && !isNoteOff(e)) setup.push(e);
      return;
    }
    const nameEv = ti === song.titleTrack ? null : t.events.find((x) => x.status === 0xff && x.meta === 0x03);
    const instrumentEv = t.events.find((x) => x.status === 0xff && x.meta === 0x04);
    const groups: (number | null)[] = split && chans.length > 1 ? chans : [chans.length === 1 ? chans[0] : null];
    const here: Lane[] = groups.map((ch) => ({
      id: groups.length > 1 ? `t${ti}c${ch}` : `t${ti}`,
      track: ti,
      channel: ch,
      split: groups.length > 1,
      trackName: nameEv ? decodeText(nameEv.data) : '',
      instrument: instrumentEv ? decodeText(instrumentEv.data) : '',
      program: null,
      drums: false,
      notes: [],
      low: 0,
      high: 0,
      role: 'melody',
      drumKeys: [],
      bend: false,
      sustain: false,
      events: [],
      end: t.end,
    }));
    // Each channel event to the lane of its channel; one on a channel without notes to the first.
    for (const e of t.events) {
      if (!isChannel(e)) continue;
      const i = groups.length > 1 ? groups.indexOf(channelOf(e)) : 0;
      here[i < 0 ? 0 : i].events.push(e);
    }
    out.push(...here);
    firstOfTrack.set(ti, here[0]);
  });

  // Setup from tracks without notes goes to the first lane on its channel, ahead of the lane's own
  // events at the same tick.
  for (const lane of out) {
    const chans = lane.channel === null ? new Set(lane.events.map(channelOf)) : new Set([lane.channel]);
    const mine = setup.filter((e) => chans.has(channelOf(e)));
    if (!mine.length) continue;
    for (const e of mine) setup.splice(setup.indexOf(e), 1);
    lane.events = [...mine, ...lane.events].sort((a, c) => a.tick - c.tick);
  }

  for (const lane of out) {
    const chans = new Set(lane.events.filter(isNoteOn).map(channelOf));
    lane.drums = [...chans].every((c) => c === 9);
    lane.notes = notesOf(lane.events, lane.end);
    let low = 127;
    let high = 0;
    for (const n of lane.notes) {
      if (n.key < low) low = n.key;
      if (n.key > high) high = n.key;
    }
    lane.low = low;
    lane.high = high;
    const isProgram = (e: Ev) => (e.status & 0xf0) === 0xc0 && (lane.channel === null || channelOf(e) === lane.channel);
    const pc = lane.events.find(isProgram) ?? (lane.channel === null ? undefined : song.tracks.flatMap((t) => t.events).find(isProgram));
    lane.program = pc ? pc.data[0] : null;
    lane.role = roleOf(lane.notes, lane.drums, song.ppq);
    if (lane.drums) {
      const counts = new Map<number, number>();
      for (const n of lane.notes) counts.set(n.key, (counts.get(n.key) ?? 0) + 1);
      lane.drumKeys = [...counts].map(([key, count]) => ({ key, count })).sort((a, c) => c.count - a.count || a.key - c.key);
    }
    lane.bend = lane.events.some((e) => (e.status & 0xf0) === 0xe0 && (e.data[0] !== 0 || e.data[1] !== 64));
    lane.sustain = lane.events.some((e) => (e.status & 0xf0) === 0xb0 && e.data[0] === 64 && e.data[1] >= 64);
  }

  // Each track's own meta events (lyrics, text, an instrument's name, sequencer data) ride with
  // its first lane, ahead of its notes at the same tick; the song's go to the tempo track.
  for (const [ti, lane] of firstOfTrack) {
    const metas = song.tracks[ti].events.filter((e) => e.status === 0xff && !GLOBAL_META.has(e.meta) && !DROPPED_META.has(e.meta) && e.meta !== 0x03);
    if (metas.length) lane.events = [...metas, ...lane.events].sort((a, c) => a.tick - c.tick);
  }
  return out;
}

// ── Writing ───────────────────────────────────────────────────────────────────────────

/** The tempo track's events: the song's meta events from every track, SysEx, the song's name, and
 *  the meta events of tracks without notes (a karaoke file's words). */
function conductor(song: Song): Ev[] {
  const withNotes = new Set(song.tracks.map((t, i) => (t.events.some(isNoteOn) ? i : -1)).filter((i) => i >= 0));
  const out: Ev[] = [];
  song.tracks.forEach((t, ti) => {
    for (const e of t.events) {
      if (e.status === 0xf0 || e.status === 0xf7) out.push(e);
      else if (e.status !== 0xff || DROPPED_META.has(e.meta)) continue;
      else if (GLOBAL_META.has(e.meta)) out.push(e);
      else if (e.meta === 0x03) continue;
      else if (!withNotes.has(ti)) out.push(e);
    }
  });
  return out.sort((a, c) => a.tick - c.tick || a.seq - c.seq);
}

function trackBytes(events: Ev[], name: string | null, end: number): Uint8Array {
  const out: number[] = [];
  let last = 0;
  if (name !== null) {
    const text = encodeText(name);
    out.push(0, 0xff, 0x03, ...vlq(text.length), ...text);
  }
  for (const e of events) {
    out.push(...vlq(e.tick - last));
    last = e.tick;
    if (e.status === 0xff) out.push(0xff, e.meta, ...vlq(e.data.length), ...e.data);
    else if (e.status === 0xf0 || e.status === 0xf7) out.push(e.status, ...vlq(e.data.length), ...e.data);
    else out.push(e.status, ...e.data);
  }
  out.push(...vlq(Math.max(0, end - last)), 0xff, 0x2f, 0x00);
  return new Uint8Array(out);
}

function chunk(id: string, body: Uint8Array): Uint8Array {
  const out = new Uint8Array(8 + body.length);
  for (let i = 0; i < 4; i++) out[i] = id.charCodeAt(i);
  out[4] = body.length >>> 24;
  out[5] = (body.length >>> 16) & 0xff;
  out[6] = (body.length >>> 8) & 0xff;
  out[7] = body.length & 0xff;
  out.set(body, 8);
  return out;
}

/** A stretch of the song in ticks, `from` up to (not with) `to`: bars to save on their own. */
export interface Span {
  from: number;
  to: number;
}

/** Meta events that still hold when a span starts later: tempo, metre, key, copyright, an
 *  instrument's name, a program's name, a device, sequencer data. Text, lyrics, markers and cues
 *  belong to their moment, and an SMPTE offset to the song's start. */
const CARRIED_META = new Set([0x51, 0x58, 0x59, 0x02, 0x04, 0x08, 0x09, 0x7f]);

/**
 * The events of a span, moved to start at 0, so it sounds as it did in the song: what was set
 * before it (the last tempo, metre and key; each channel's program, controllers, pressure and
 * bend; SysEx) comes first at 0, a note still sounding where the span starts is struck again there,
 * and a note still sounding where it ends is let go there. Events must be in time order.
 */
export function cut(events: Ev[], span: Span): Ev[] {
  const { from, to } = span;
  const set = new Map<string, Ev>();
  const sysex: Ev[] = [];
  const held = new Map<number, Ev[]>();
  const keyOf = (e: Ev) => channelOf(e) * 128 + e.data[0];
  let i = 0;
  for (; i < events.length && events[i].tick < from; i++) {
    const e = events[i];
    if (isChannel(e)) {
      const kind = e.status & 0xf0;
      if (isNoteOn(e)) held.set(keyOf(e), [...(held.get(keyOf(e)) ?? []), e]);
      else if (isNoteOff(e)) held.get(keyOf(e))?.shift();
      else if (kind === 0xb0) set.set(`${e.status}:${e.data[0]}`, e);
      else if (kind !== 0xa0) set.set(`${e.status}`, e);
    } else if (e.status === 0xf0 || e.status === 0xf7) sysex.push(e);
    else if (CARRIED_META.has(e.meta)) set.set(`m${e.meta}`, e);
  }
  // A note let go right where the span starts isn't struck again.
  const skip = new Set<Ev>();
  for (let j = i; j < events.length && events[j].tick === from; j++) {
    const e = events[j];
    if (isChannel(e) && isNoteOff(e) && held.get(keyOf(e))?.length) {
      held.get(keyOf(e))!.shift();
      skip.add(e);
    }
  }
  const at = (e: Ev, tick: number): Ev => ({ ...e, tick });
  const out = [...sysex, ...set.values()].sort((a, c) => a.tick - c.tick || a.seq - c.seq).map((e) => at(e, 0));
  const sounding = new Map<number, number>();
  for (const [k, list] of held) {
    for (const e of list) out.push(at(e, 0));
    if (list.length) sounding.set(k, list.length);
  }
  for (; i < events.length && events[i].tick < to; i++) {
    const e = events[i];
    if (skip.has(e)) continue;
    if (isChannel(e) && isNoteOn(e)) sounding.set(keyOf(e), (sounding.get(keyOf(e)) ?? 0) + 1);
    else if (isChannel(e) && isNoteOff(e)) {
      const n = sounding.get(keyOf(e)) ?? 0;
      if (!n) continue;
      sounding.set(keyOf(e), n - 1);
    }
    out.push(at(e, e.tick - from));
  }
  const last = events.at(-1)?.seq ?? 0;
  for (const [k, n] of sounding) {
    for (let j = 0; j < n; j++) out.push({ tick: to - from, status: 0x80 | (k >> 7), meta: 0, data: new Uint8Array([k & 127, 0]), seq: last + 1 });
  }
  return out;
}

/**
 * A format-1 file: the tempo track, then each lane given with its name, in the order given. The
 * song's name stays on the tempo track. With a span, only those bars, starting at 0 (see cut()).
 */
export function write(song: Song, parts: { lane: Lane; name: string }[], span: Span | null = null): Uint8Array {
  const head = new Uint8Array([0, 1, (parts.length + 1) >> 8, (parts.length + 1) & 0xff, song.ppq >> 8, song.ppq & 0xff]);
  const len = span ? span.to - span.from : 0;
  const lastLane = Math.max(0, ...parts.map((p) => p.lane.events.at(-1)?.tick ?? 0));
  const tempoTrack = span ? cut(conductor(song), span) : conductor(song);
  const chunks = [chunk('MThd', head), chunk('MTrk', trackBytes(tempoTrack, song.title || null, span ? len : Math.max(song.fileEnd, lastLane)))];
  for (const { lane, name } of parts) {
    if (span) {
      chunks.push(chunk('MTrk', trackBytes(cut(lane.events, span), name, len)));
      continue;
    }
    const end = Math.max(lane.end, lane.events.at(-1)?.tick ?? 0);
    chunks.push(chunk('MTrk', trackBytes(lane.events, name, end)));
  }
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let p = 0;
  for (const c of chunks) {
    out.set(c, p);
    p += c.length;
  }
  return out;
}

// ── Time ──────────────────────────────────────────────────────────────────────────────

/** Seconds from the start to a tick, through the tempo map. */
export function secondsAt(song: Song, tick: number): number {
  let s = 0;
  for (let i = 0; i < song.tempos.length; i++) {
    const t = song.tempos[i];
    const next = song.tempos[i + 1]?.tick ?? Infinity;
    if (tick <= t.tick) break;
    const span = Math.min(tick, next) - t.tick;
    s += (span / song.ppq) * (t.us / 1e6);
  }
  return s;
}

/** The tick at a time in seconds. */
export function tickAt(song: Song, seconds: number): number {
  let s = 0;
  for (let i = 0; i < song.tempos.length; i++) {
    const t = song.tempos[i];
    const next = song.tempos[i + 1]?.tick ?? Infinity;
    const perTick = t.us / 1e6 / song.ppq;
    const span = (next - t.tick) * perTick;
    if (seconds <= s + span) return t.tick + (seconds - s) / perTick;
    s += span;
  }
  return 0;
}

/** The ticks where bars start, up to the first at or after `until` (a metre change starts a new
 *  bar). */
export function barStarts(song: Song, until = song.endTick): number[] {
  const out: number[] = [];
  const ms = song.meters;
  for (let i = 0; i < ms.length; i++) {
    const m = ms[i];
    const next = ms[i + 1]?.tick ?? Infinity;
    const len = Math.max(1, Math.round((song.ppq * 4 * m.num) / m.den));
    for (let t = m.tick; t < next; t += len) {
      out.push(t);
      if (t >= until || out.length > 20000) return out;
    }
  }
  return out;
}

/** How many bars the song runs (a bar begun counts). */
export function barCount(song: Song): number {
  const starts = barStarts(song);
  const last = starts.filter((t) => t < song.endTick).length;
  return Math.max(1, last);
}

/**
 * From bar `first` to bar `end` (counted from 1, clamped to the song) as a span of ticks, or null
 * when that is the whole song. It stops where `end` starts, so 29 to 37 is eight bars; with
 * `whole`, `end` is kept too. At least one bar. A missing `first` is bar 1; a missing `end`, the
 * song's end.
 */
export function barSpan(song: Song, first: number | null, end: number | null, whole = false): (Span & { first: number; last: number }) | null {
  const starts = barStarts(song);
  const total = barCount(song);
  const a = Math.min(total, Math.max(1, Math.floor(first ?? 1)));
  const b = Math.min(total, Math.max(a, end === null ? total : Math.floor(end) - (whole ? 0 : 1)));
  if (a === 1 && b === total) return null;
  return { from: starts[a - 1], to: starts[b] ?? Math.max(song.endTick, starts[b - 1] + 1), first: a, last: b };
}

// ── Keys ──────────────────────────────────────────────────────────────────────────────

export const mod = (a: number, n: number) => ((a % n) + n) % n;

/** Spelled as Pitcher spells them, in the letters DAWs use (Fundus's fonts have no ♯ or ♭). */
export const MINOR_KEYS = ['Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'Abm', 'Am', 'Bbm', 'Bm'];
export const MAJOR_KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
export const keyName = (k: Key) => (k.minor ? MINOR_KEYS : MAJOR_KEYS)[mod(k.pc, 12)];
/** The Camelot code: 8A is A minor, 8B is C major. */
export const camelot = (k: Key) => `${mod(mod((k.pc - (k.minor ? 9 : 0)) * 7, 12) + 7, 12) + 1}${k.minor ? 'A' : 'B'}`;

// Krumhansl and Kessler's key profiles.
const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

function correlate(x: number[], y: number[]): number {
  const mx = x.reduce((a, b) => a + b, 0) / 12;
  const my = y.reduce((a, b) => a + b, 0) / 12;
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < 12; i++) {
    num += (x[i] - mx) * (y[i] - my);
    dx += (x[i] - mx) ** 2;
    dy += (y[i] - my) ** 2;
  }
  return dx && dy ? num / Math.sqrt(dx * dy) : 0;
}

/**
 * The key the notes are in (drums left out): each pitch class weighted by how long it sounds, a
 * bass lane's half again (a bass line names the tonic), matched against the
 * Krumhansl–Kessler profiles. `fit` is the match (−1 to 1); under 0.6 the key is a weak guess.
 */
export function guessKey(lanesIn: Lane[], ppq: number): (Key & { fit: number }) | null {
  const w = new Array(12).fill(0);
  for (const lane of lanesIn) {
    if (lane.drums) continue;
    // A note held for bars counts as one held for a bar.
    const weight = (n: Note) => Math.min(n.len, 4 * ppq) || 1;
    for (const n of lane.notes) w[n.key % 12] += weight(n) * (lane.role === 'bass' ? 1.5 : 1);
  }
  if (w.every((v) => v === 0)) return null;
  const fitOf = (pc: number, minor: boolean) => {
    const profile = minor ? MINOR : MAJOR;
    return correlate(w, profile.map((_, i) => profile[mod(i - pc, 12)]));
  };
  let best: Key & { fit: number } = { pc: 0, minor: false, fit: -2 };
  for (let pc = 0; pc < 12; pc++) {
    for (const minor of [false, true]) {
      const fit = fitOf(pc, minor);
      if (fit > best.fit) best = { pc, minor, fit };
    }
  }
  // A major key and its relative minor share their notes; when the two fit about as well, the
  // lowest note of the first and the last bar that sound (songs mostly start and end on the
  // tonic) decide.
  const rel = { pc: mod(best.pc + (best.minor ? 3 : 9), 12), minor: !best.minor };
  const relFit = fitOf(rel.pc, rel.minor);
  if (relFit >= best.fit - 0.12) {
    const tonal = lanesIn.filter((l) => !l.drums).flatMap((l) => l.notes);
    if (tonal.length) {
      const bar = 4 * ppq;
      let first = Infinity;
      let last = 0;
      for (const n of tonal) {
        if (n.tick < first) first = n.tick;
        if (n.tick > last) last = n.tick;
      }
      const lowest = (from: number, to: number) => tonal.filter((n) => n.tick >= from && n.tick < to).reduce((a, n) => (n.key < a.key ? n : a)).key % 12;
      const hints = [lowest(first, first + bar), lowest(last - bar + 1, last + 1)];
      const votes = (pc: number) => hints.filter((h) => h === pc).length;
      if (votes(rel.pc) > votes(best.pc)) return { ...rel, fit: relFit };
    }
  }
  return best;
}

// ── Notes ─────────────────────────────────────────────────────────────────────────────

export type MiddleC = 3 | 4 | 5;
const NOTE = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

/** A key's name, middle C (60) being C3, C4 or C5 as the DAW counts. */
export const noteName = (key: number, middleC: MiddleC = 4) => `${NOTE[key % 12]}${Math.floor(key / 12) + middleC - 5}`;

/** A tempo as it's written: 150, 128.5, 174.25. */
export const formatBpm = (bpm: number) => String(Math.round(bpm * 100) / 100);

/** A file name's safe form of a track's name. */
export const safeName = (s: string) =>
  s
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60) || 'track';
