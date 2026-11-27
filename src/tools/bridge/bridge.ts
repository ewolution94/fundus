// The logic of F-510 Bridge days: which days are free (the weekend, or the days someone doesn't
// work, and the holidays they count), the stretches where a few leave days join free days into a
// long break, ranked by days off per leave day, and the plan that spends a number of leave days on
// the most days off in a row; the plan as an .ics of all-day events. Plain TypeScript with
// erasable types; dates are ISO strings and day numbers (dates.ts).

import { toDays, fromDays, weekdayOfDays } from '../dates/dates.ts';
import { holidays, partialKey, type Holiday, type Region } from './holidays.ts';

export interface Options {
  year: number;
  region: Region;
  /** The weekdays someone works, 1 = Monday … 7 = Sunday. */
  workdays: number[];
  /** The partial holidays (by partialKey) that hold where they are. */
  counted: string[];
  /** Leave only between these days (ISO, both included), if given. */
  from?: string;
  to?: string;
}

export interface Day {
  n: number;
  iso: string;
  /** 1 = Monday … 7 = Sunday. */
  wd: number;
  holiday?: Holiday;
  /** The holiday holds here (not one of the partial ones left out). */
  counts: boolean;
  /** Off anyway: not a workday, or a holiday that counts. */
  free: boolean;
}

export interface Stretch {
  /** The break's first and last day (ISO), free days and leave together. */
  start: string;
  end: string;
  /** Days off in a row. */
  length: number;
  /** The leave days it takes (ISO). */
  leave: string[];
  /** The holidays on workdays it builds on. */
  holidays: Holiday[];
  /** Days off per leave day. */
  ratio: number;
}

export interface Plan {
  stretches: Stretch[];
  used: number;
  daysOff: number;
  left: number;
}

/** The days around a year: the year itself and three weeks either side, for breaks across New Year. */
const MARGIN = 21;
/** The longest stretch looked at: three working weeks of leave. */
export const MAX_COST = 15;

export function calendar(o: Options): Day[] {
  const first = toDays(`${o.year}-01-01`) - MARGIN;
  const last = toDays(`${o.year}-12-31`) + MARGIN;
  const byIso = new Map<string, Holiday>();
  for (const y of [o.year - 1, o.year, o.year + 1]) for (const h of holidays(y, o.region)) byIso.set(h.iso, h);
  const work = new Set(o.workdays);
  const out: Day[] = [];
  for (let n = first; n <= last; n++) {
    const iso = fromDays(n);
    const wd = weekdayOfDays(n);
    const holiday = byIso.get(iso);
    const counts = !!holiday && (!holiday.partial || o.counted.includes(partialKey(o.region, holiday)));
    out.push({ n, iso, wd, holiday, counts, free: !work.has(wd) || counts });
  }
  return out;
}

/** May a leave day fall here: in the year, and inside the range if there is one. */
function allowed(o: Options, iso: string): boolean {
  if (iso.slice(0, 4) !== String(o.year)) return false;
  if (o.from && iso < o.from) return false;
  if (o.to && iso > o.to) return false;
  return true;
}

interface Block {
  /** Index into the days. */
  start: number;
  end: number;
}

function blocks(days: Day[]): Block[] {
  const out: Block[] = [];
  for (let i = 0; i < days.length; i++) {
    if (!days[i].free) continue;
    let j = i;
    while (j + 1 < days.length && days[j + 1].free) j++;
    out.push({ start: i, end: j });
    i = j;
  }
  return out;
}

interface Candidate extends Stretch {
  /** Block indices it joins, first and last. */
  i: number;
  j: number;
  cost: number;
}

/**
 * Every stretch that joins free blocks with leave in between: from block i to block j, the
 * workdays between them taken. A stretch never leaves a gap half taken (that's a longer one).
 */
function candidates(days: Day[], bs: Block[], o: Options): Candidate[] {
  const out: Candidate[] = [];
  for (let i = 0; i < bs.length; i++) {
    let cost = 0;
    const leave: string[] = [];
    let ok = true;
    for (let j = i + 1; j < bs.length && ok; j++) {
      for (let k = bs[j - 1].end + 1; k < bs[j].start; k++) {
        if (!allowed(o, days[k].iso)) {
          ok = false;
          break;
        }
        leave.push(days[k].iso);
        cost++;
      }
      if (!ok || cost > MAX_COST) break;
      const start = bs[i].start;
      const end = bs[j].end;
      const length = end - start + 1;
      const hs: Holiday[] = [];
      for (let k = start; k <= end; k++) if (days[k].counts && days[k].holiday && o.workdays.includes(days[k].wd)) hs.push(days[k].holiday!);
      out.push({ i, j, cost, start: days[start].iso, end: days[end].iso, length, leave: [...leave], holidays: hs, ratio: length / cost });
    }
  }
  return out;
}

const strip = ({ i: _i, j: _j, cost: _c, ...s }: Candidate): Stretch => s;

const byRatio = (a: Stretch, b: Stretch) => b.ratio - a.ratio || b.length - a.length || (a.start < b.start ? -1 : 1);

/**
 * The stretches a holiday makes worth it, best first: days off per leave day, then the longer.
 * Only ones whose leave falls in the year (and the range), with at most `most` leave days.
 */
export function bridges(o: Options, most = MAX_COST): Stretch[] {
  const days = calendar(o);
  return candidates(days, blocks(days), o)
    .filter((c) => c.holidays.length && c.cost <= most)
    .map(strip)
    .sort(byRatio);
}

/**
 * The plan: stretches that don't touch, their leave together at most `budget` days, with the most
 * days off in a row between them (and of plans as good, the one with fewer leave days).
 */
export function plan(o: Options, budget: number): Plan {
  const days = calendar(o);
  const bs = blocks(days);
  const all = candidates(days, bs, o).filter((c) => c.cost <= budget);
  const from: Candidate[][] = bs.map(() => []);
  for (const c of all) from[c.i].push(c);
  const B = Math.max(0, Math.floor(budget));
  // best[i][b]: most value from block i on with b days; value = days off × 1000 − leave used.
  const best: Float64Array[] = Array.from({ length: bs.length + 1 }, () => new Float64Array(B + 1));
  const choice: Int32Array[] = Array.from({ length: bs.length + 1 }, () => new Int32Array(B + 1).fill(-1));
  for (let i = bs.length - 1; i >= 0; i--) {
    for (let b = 0; b <= B; b++) {
      let v = best[i + 1][b];
      let pick = -1;
      from[i].forEach((c, k) => {
        if (c.cost > b) return;
        const w = c.length * 1000 - c.cost + best[c.j + 1][b - c.cost];
        if (w > v) {
          v = w;
          pick = k;
        }
      });
      best[i][b] = v;
      choice[i][b] = pick;
    }
  }
  const stretches: Stretch[] = [];
  let i = 0;
  let b = B;
  while (i < bs.length) {
    const k = choice[i][b];
    if (k < 0) {
      i++;
      continue;
    }
    const c = from[i][k];
    stretches.push(strip(c));
    b -= c.cost;
    i = c.j + 1;
  }
  const used = stretches.reduce((s, x) => s + x.leave.length, 0);
  return { stretches, used, daysOff: stretches.reduce((s, x) => s + x.length, 0), left: B - used };
}

// ── The list to tick ─────────────────────────────────────────────────────────────────────────

/** A stretch by its first and last day: two different stretches never share both. */
export const keyOf = (s: Stretch) => `${s.start}/${s.end}`;

/** Two stretches share a day (so only one of them can be taken). */
export const overlaps = (a: Stretch, b: Stretch) => a.start <= b.end && b.start <= a.end;

/**
 * The breaks to choose from, best first (days off per leave day, then the longer): every break of
 * the plan for `budget` (the planner's choice, ticked to begin with) and the best bridges besides,
 * `count` in all, or the plan and four more when the plan alone is longer.
 */
export function choices(o: Options, budget: number, count = 12): { list: Stretch[]; plan: Plan } {
  const p = plan(o, budget);
  const seen = new Set(p.stretches.map(keyOf));
  const list = [...p.stretches];
  const size = Math.max(count, p.stretches.length + 4);
  for (const s of bridges(o)) {
    if (list.length >= size) break;
    if (seen.has(keyOf(s))) continue;
    seen.add(keyOf(s));
    list.push(s);
  }
  return { list: list.sort(byRatio), plan: p };
}

/** The ticked one a break would overlap, if any (itself aside). */
export const clash = (s: Stretch, ticked: Stretch[]) => ticked.find((t) => keyOf(t) !== keyOf(s) && overlaps(t, s));

export interface Tally {
  used: number;
  daysOff: number;
  breaks: number;
  /** The leave days still free; below zero when more are ticked than there are. */
  left: number;
}

/** What the ticked breaks come to. */
export function tally(ticked: Stretch[], budget: number): Tally {
  const used = ticked.reduce((s, x) => s + x.leave.length, 0);
  return { used, daysOff: ticked.reduce((s, x) => s + x.length, 0), breaks: ticked.length, left: budget - used };
}

/**
 * The holidays a break builds on, named short and once each ("Christmas" for both days of it,
 * "Easter" for Good Friday with Easter Monday), in date order.
 */
export function named(hs: Holiday[], short: Record<string, { en: string; de: string }>): { en: string; de: string }[] {
  const keys = hs.map((h) => h.key);
  const easter = keys.includes('goodFriday') && keys.includes('easterMonday');
  const out: { en: string; de: string }[] = [];
  const seen = new Set<string>();
  for (const h of hs) {
    const k = easter && (h.key === 'goodFriday' || h.key === 'easterMonday') ? 'easter' : h.key;
    const name = short[k] ?? { en: h.en, de: h.de };
    if (seen.has(name.en)) continue;
    seen.add(name.en);
    out.push(name);
  }
  return out;
}

// ── .ics ─────────────────────────────────────────────────────────────────────────────────────

const icsText = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** RFC 5545 folding: lines of at most 75 octets, continued with a space. */
function fold(line: string): string {
  const bytes = new TextEncoder();
  if (bytes.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let cur = '';
  let size = 0;
  for (const ch of line) {
    const n = bytes.encode(ch).length;
    if (size + n > (parts.length ? 74 : 75)) {
      parts.push(cur);
      cur = '';
      size = 0;
    }
    cur += ch;
    size += n;
  }
  parts.push(cur);
  return parts.join('\r\n ');
}

/** Runs of consecutive leave days, each [first, last] ISO. */
export function runs(leave: string[]): [string, string][] {
  const out: [string, string][] = [];
  const sorted = [...leave].sort();
  for (const iso of sorted) {
    const last = out[out.length - 1];
    if (last && toDays(iso) === toDays(last[1]) + 1) last[1] = iso;
    else out.push([iso, iso]);
  }
  return out;
}

export interface IcsWords {
  summary: string;
  /** The description of a run, given the stretch it belongs to. */
  describe: (s: Stretch) => string;
}

/** The plan as a calendar: one all-day event per run of leave days. */
export function ics(stretches: Stretch[], words: IcsWords, stamp: Date = new Date()): string {
  const dt = (iso: string) => iso.replace(/-/g, '');
  const now = stamp.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Fundus//Bridge days//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const s of stretches) {
    for (const [a, z] of runs(s.leave)) {
      lines.push(
        'BEGIN:VEVENT',
        `UID:leave-${dt(a)}-${dt(z)}@fundus.ewolution.cloud`,
        `DTSTAMP:${now}`,
        `DTSTART;VALUE=DATE:${dt(a)}`,
        `DTEND;VALUE=DATE:${dt(fromDays(toDays(z) + 1))}`,
        `SUMMARY:${icsText(words.summary)}`,
        `DESCRIPTION:${icsText(words.describe(s))}`,
        'TRANSP:OPAQUE',
        'END:VEVENT',
      );
    }
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}
