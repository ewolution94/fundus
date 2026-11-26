// The metronome's timing, without the sound: a lookahead scheduler's arithmetic (a timer every 25 ms
// asks for every click due in the next 100 ms, each placed on the audio clock), the bar, the accent and
// the subdivisions, tap tempo, and the tempo's Italian name. Plain TypeScript, tested in node.

export const MIN_BPM = 30;
export const MAX_BPM = 300;
export const MAX_BEATS = 12;
export const MAX_SUBDIVISIONS = 4;

/** How often the page looks ahead, and how far (seconds). */
export const TIMER_MS = 25;
export const AHEAD = 0.1;
/** How far it looks ahead while the page is hidden, when the browser runs timers once a second. */
export const AHEAD_HIDDEN = 1.5;

export const clampBpm = (bpm: number) => (Number.isFinite(bpm) ? Math.round(Math.min(MAX_BPM, Math.max(MIN_BPM, bpm))) : 120);
export const clampBeats = (n: number) => (Number.isFinite(n) ? Math.round(Math.min(MAX_BEATS, Math.max(1, n))) : 4);
export const clampSub = (n: number) => (Number.isFinite(n) ? Math.round(Math.min(MAX_SUBDIVISIONS, Math.max(1, n))) : 1);

/** One click: when (audio clock), which beat of the bar (0 is the one), which part of the beat. */
export interface Click {
  time: number;
  beat: number;
  sub: number;
  /** The loud one: the bar's first beat, when the accent is on. */
  accent: boolean;
}

export interface Meter {
  bpm: number;
  beats: number;
  subdivisions: number;
  accent: boolean;
}

/** The time between two clicks. */
export const gap = (m: Pick<Meter, 'bpm' | 'subdivisions'>) => 60 / clampBpm(m.bpm) / clampSub(m.subdivisions);

/**
 * Where the scheduler is: the next click's time and place. Each call to `due` hands out every click
 * before `until` and moves on; a tempo or bar changed between calls applies from the next click on.
 */
export class Schedule {
  next: number;
  beat = 0;
  sub = 0;

  constructor(start: number) {
    this.next = start;
  }

  due(until: number, m: Meter): Click[] {
    const out: Click[] = [];
    const beats = clampBeats(m.beats);
    const subs = clampSub(m.subdivisions);
    if (this.beat >= beats) this.beat = 0;
    if (this.sub >= subs) {
      this.sub = 0;
      this.beat = (this.beat + 1) % beats;
    }
    // A bound, in case a caller asks far ahead (a page that slept catches up first).
    let guard = 0;
    while (this.next < until && guard++ < 400) {
      out.push({ time: this.next, beat: this.beat, sub: this.sub, accent: m.accent && this.beat === 0 && this.sub === 0 && beats > 1 });
      this.next += gap(m);
      this.sub++;
      if (this.sub >= subs) {
        this.sub = 0;
        this.beat = (this.beat + 1) % beats;
      }
    }
    return out;
  }

  /** After a pause longer than the lookahead (a hidden page's late timer), skip what's been missed
   *  instead of playing it all at once. */
  catchUp(now: number, m: Meter) {
    if (this.next >= now) return;
    const g = gap(m);
    const missed = Math.ceil((now - this.next) / g);
    const subs = clampSub(m.subdivisions);
    const beats = clampBeats(m.beats);
    const total = this.beat * subs + this.sub + missed;
    this.next += missed * g;
    this.sub = total % subs;
    this.beat = Math.floor(total / subs) % beats;
  }
}

// ── Tap tempo ───────────────────────────────────────────────────────────────────────────

/** Taps further apart than this start over. */
export const TAP_RESET = 2;
/** The tempo comes from the last this many taps. */
export const TAPS = 4;

/** The taps kept after one at `now` (seconds): the last four, or a fresh start after a pause. */
export function tap(taps: number[], now: number): number[] {
  const last = taps.at(-1);
  if (last === undefined || now - last > TAP_RESET || now <= last) return [now];
  return [...taps, now].slice(-TAPS);
}

/** The tempo the taps give (whole BPM in range), or null with fewer than two. */
export function tapBpm(taps: number[]): number | null {
  if (taps.length < 2) return null;
  const span = taps[taps.length - 1] - taps[0];
  if (span <= 0) return null;
  return clampBpm(60 / (span / (taps.length - 1)));
}

// ── Words ───────────────────────────────────────────────────────────────────────────────

/** The tempo's traditional name, roughly (the books disagree at the edges). */
export function tempoName(bpm: number): string {
  if (bpm < 40) return 'Grave';
  if (bpm < 60) return 'Largo';
  if (bpm < 66) return 'Larghetto';
  if (bpm < 76) return 'Adagio';
  if (bpm < 108) return 'Andante';
  if (bpm < 120) return 'Moderato';
  if (bpm < 156) return 'Allegro';
  if (bpm < 176) return 'Vivace';
  if (bpm < 200) return 'Presto';
  return 'Prestissimo';
}
