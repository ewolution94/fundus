// A song on the desk: opened, its waveform, its tags and cover, the grid found in it, the part kept
// and the player. Trim a song and Song to video both work from one.

import { words } from '../../lib/i18n.svelte.ts';
import { shared } from '../../lib/settings.svelte.ts';
import { clear } from '../../lib/leave.svelte.ts';
import { isAudio, isVideo } from '../../lib/files.ts';
import { formatNumber } from '../../lib/numbers.ts';
import { LIMIT, RATE, formatName, overLimit, peaks } from '../audio/audio.ts';
import { Problem, channelsOf, decode, isPhone, probe } from '../audio/media.ts';
import { findGrid } from './analyse.ts';
import { coverOf, readTags } from './tags.ts';
import { SongPlayer } from './player.svelte.ts';
import { isTrimmed, moveEdge, regrid, resnap, whole, type Fades, type Grid, type Span, type Step } from './songcut.ts';
import type { MetadataTags } from 'mediabunny';

export interface Song {
  file: File;
  buffer: AudioBuffer;
  /** The loudest sample in each `PEAK` samples. */
  peaks: Float32Array;
  /** The loudest of them all. */
  top: number;
  duration: number;
  tags: MetadataTags;
  cover: Blob | null;
}

/** Samples a peak stands for: about 3 ms, enough for the closest look. */
const PEAK = 128;
const breathe = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

const w = words({
  en: {
    notSound: '{name} isn’t a sound.',
    unreadable: 'This browser can’t read the sound in {name} ({format}).',
    unreadableBare: 'This browser can’t read the sound in {name}.',
    tooLong: '{name} runs {minutes} minutes, longer than Fundus opens at once on this device: up to {computer} minutes on a computer, {phone} on a phone.',
  },
  de: {
    notSound: '{name} ist kein Ton.',
    unreadable: 'Dieser Browser kann den Ton in {name} ({format}) nicht lesen.',
    unreadableBare: 'Dieser Browser kann den Ton in {name} nicht lesen.',
    tooLong: '{name} dauert {minutes} Minuten, länger als Fundus auf diesem Gerät auf einmal öffnet: bis zu {computer} Minuten am Computer, {phone} am Handy.',
  },
});

export class SongDesk {
  song = $state.raw<Song | null>(null);
  /** The song being read, by name. */
  reading = $state<string | null>(null);
  error = $state<string | null>(null);
  player = new SongPlayer();

  /** What the edges show while they move… */
  span = $state<Span>({ start: 0, end: 0 });
  /** …and what a result is made for, once a move ends. */
  kept = $state<Span>({ start: 0, end: 0 });
  /** Where the bars fall; null while the song is still being listened to. */
  grid = $state<Grid | null>(null);
  /** The tempo as it was found (null: none stood out), and how clearly (0–1). */
  found = $state<{ bpm: number; confidence: number } | null>(null);
  /** The window the waveform shows. */
  view = $state<Span>({ start: 0, end: 0 });
  /** One more with each song: a job's key. */
  generation = $state(0);

  #latest = 0;
  /** What the edges sit on, asked for when needed (a tool remembers it). */
  #step: () => Step;

  constructor(step: () => Step) {
    this.#step = step;
  }

  get trimmed() {
    return !!this.song && isTrimmed(this.kept, this.song.duration);
  }

  /** The grid the edges sit on now: none (any moment) until it's found. */
  get step(): Step {
    return this.grid ? this.#step() : 'time';
  }

  /** Opens a song; `keep` and `grid` are what it had when its work was set aside. */
  async open(file: File, keep?: Span, grid?: Grid): Promise<boolean> {
    const me = ++this.#latest;
    const stale = () => me !== this.#latest;
    this.error = null;
    if (!isAudio(file) && !isVideo(file)) {
      this.error = w('notSound', { name: file.name });
      return false;
    }
    this.reading = file.name;
    try {
      const phone = isPhone();
      const refuse = (seconds: number) => {
        const minutes = overLimit(seconds, phone);
        if (minutes) throw new Problem('tooLong', minutes);
      };
      refuse(await probe(file));
      const [buffer, tags] = await Promise.all([decode(file), readTags(file)]);
      refuse(buffer.duration);
      if (stale()) return false;
      const channels = channelsOf(buffer);
      const n = Math.max(1, Math.ceil(buffer.length / PEAK));
      const out = new Float32Array(n);
      for (let b = 0; b < n; b += 20_000) {
        peaks(channels, n, out, b, Math.min(n, b + 20_000));
        await breathe();
        if (stale()) return false;
      }
      let top = 0.05;
      for (const p of out) if (p > top) top = p;
      const duration = buffer.length / RATE;
      this.player.load(buffer);
      this.span = keep ? { start: Math.min(keep.start, duration), end: Math.min(keep.end, duration) } : whole(duration);
      this.kept = { ...this.span };
      this.player.head = this.span.start;
      this.view = whole(duration);
      this.grid = grid ?? null;
      this.found = grid ? { bpm: grid.bpm, confidence: 1 } : null;
      this.generation++;
      this.song = { file, buffer, peaks: out, top, duration, tags, cover: coverOf(tags) };
      if (!grid) void this.#listen(buffer, stale);
      return true;
    } catch (error) {
      if (!stale()) this.error = this.#why(file, error);
      return false;
    } finally {
      if (!stale()) this.reading = null;
    }
  }

  async #listen(buffer: AudioBuffer, stale: () => boolean) {
    // A song that's silent, or a worker that wouldn't start: a grid to set by hand.
    const grid = await findGrid(buffer).catch(() => ({ bpm: 120, offset: 0, confidence: 0 }));
    if (stale()) return;
    this.found = grid.confidence > 0 ? { bpm: grid.bpm, confidence: grid.confidence } : null;
    this.grid = { bpm: grid.bpm, offset: grid.offset, beats: 4 };
  }

  #why(file: File, error: unknown): string {
    if (error instanceof Problem && error.code === 'tooLong') {
      return w('tooLong', { name: file.name, minutes: formatNumber(error.minutes, shared.decimal, { max: 1 }), computer: LIMIT.computer, phone: LIMIT.phone });
    }
    const format = formatName(file.name, file.type);
    return format ? w('unreadable', { name: file.name, format }) : w('unreadableBare', { name: file.name });
  }

  stopReading() {
    this.#latest++;
    this.reading = null;
  }

  remove() {
    this.close();
    this.error = null;
    // Nothing left to lose.
    clear();
  }

  close() {
    this.stopReading();
    this.player.load(null);
    this.song = null;
    this.grid = null;
    this.found = null;
  }

  // ── The part kept ───────────────────────────────────────────────────────────────────────

  commit() {
    this.kept = { ...this.span };
  }

  setSpan(span: Span) {
    this.span = span;
    this.commit();
  }

  reset() {
    if (this.song) this.setSpan(whole(this.song.duration));
  }

  edge(edge: 'start' | 'end', to: number) {
    if (!this.song || !this.grid) {
      if (this.song) this.span = moveEdge(this.span, edge, to, this.song.duration, { bpm: 120, offset: 0, beats: 4 }, 'time');
      return;
    }
    this.span = moveEdge(this.span, edge, to, this.song.duration, this.grid, this.step);
  }

  /** The grid changed (its tempo, its metre, its bar 1): the edges sit on the new one. */
  setGrid(grid: Grid) {
    this.grid = grid;
    this.#settle();
  }

  change(change: Partial<Pick<Grid, 'bpm' | 'beats'>>) {
    if (this.grid) this.setGrid(regrid(this.grid, change));
  }

  /** The edges sit on something else now (bars, beats, any moment). */
  stepChanged() {
    this.#settle();
  }

  #settle() {
    if (this.song && this.grid) this.setSpan(resnap(this.span, this.song.duration, this.grid, this.step));
  }

  /** Plays the part kept, or stops. */
  playCut(fades: Fades) {
    if (this.player.playing === 'cut') this.player.pause();
    else void this.player.cut(this.span, fades);
  }
}
