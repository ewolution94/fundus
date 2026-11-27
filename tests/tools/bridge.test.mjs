import { test } from 'node:test';
import assert from 'node:assert/strict';
import { easter, holidays, STATE_CODES, partialKey, SHORT } from '../../src/tools/bridge/holidays.ts';
import { bridges, plan, calendar, ics, runs, choices, keyOf, overlaps, clash, tally, named } from '../../src/tools/bridge/bridge.ts';

test('Easter by the Gregorian computus', () => {
  assert.equal(easter(2024), '2024-03-31');
  assert.equal(easter(2025), '2025-04-20');
  assert.equal(easter(2026), '2026-04-05');
  assert.equal(easter(2027), '2027-03-28');
  assert.equal(easter(2038), '2038-04-25');
  // The edges of its range: 22 March and 25 April.
  assert.equal(easter(2285), '2285-03-22');
  assert.equal(easter(1943), '1943-04-25');
  assert.equal(easter(2000), '2000-04-23');
  assert.equal(easter(2100), '2100-03-28');
});

const NATIONWIDE = ['01-01', '04-03', '04-06', '05-01', '05-14', '05-25', '10-03', '12-25', '12-26'];
const STATES_2026 = {
  BW: ['01-06', '06-04', '11-01'],
  BY: ['01-06', '06-04', '11-01', '~08-08', '~08-15'],
  BE: ['03-08'],
  BB: ['04-05', '05-24', '10-31'],
  HB: ['10-31'],
  HH: ['10-31'],
  HE: ['04-05', '05-24', '06-04'],
  MV: ['03-08', '10-31'],
  NI: ['10-31'],
  NW: ['06-04', '11-01'],
  RP: ['06-04', '11-01'],
  SL: ['06-04', '08-15', '11-01'],
  SN: ['10-31', '11-18', '~06-04'],
  ST: ['01-06', '10-31'],
  SH: ['10-31'],
  TH: ['09-20', '10-31', '~06-04'],
};

test('every state’s holidays in 2026, the partial ones marked', () => {
  assert.equal(STATE_CODES.length, 16);
  for (const state of STATE_CODES) {
    const got = holidays(2026, state).map((h) => (h.partial ? '~' : '') + h.iso.slice(5));
    const want = [...NATIONWIDE, ...STATES_2026[state]].sort((a, b) => a.replace('~', '').localeCompare(b.replace('~', '')));
    assert.deepEqual(got, want, state);
  }
  assert.deepEqual(holidays(2026, 'DE').map((h) => h.iso.slice(5)), NATIONWIDE);
  const by = holidays(2026, 'BY');
  assert.match(by.find((h) => h.key === 'peaceFestival').partial.en, /Augsburg/);
  assert.match(by.find((h) => h.key === 'assumption').partial.de, /katholischer/);
  assert.equal(holidays(2026, 'SN').find((h) => h.key === 'repentance').de, 'Buß- und Bettag');
});

test('the holidays that came and went', () => {
  const has = (year, state, key) => holidays(year, state).some((h) => h.key === key);
  // Reformation Day: everywhere in 2017, the north since 2018, never in Bavaria.
  assert.ok(has(2017, 'BY', 'reformation') && has(2017, 'NW', 'reformation'));
  assert.ok(!has(2016, 'HH', 'reformation') && has(2018, 'HH', 'reformation'));
  assert.ok(!has(2018, 'BY', 'reformation') && has(1995, 'SN', 'reformation'));
  // Women's Day: Berlin since 2019, Mecklenburg-Western Pomerania since 2023.
  assert.ok(!has(2018, 'BE', 'womensDay') && has(2019, 'BE', 'womensDay'));
  assert.ok(!has(2022, 'MV', 'womensDay') && has(2023, 'MV', 'womensDay'));
  // Children's Day in Thuringia since 2019.
  assert.ok(!has(2018, 'TH', 'childrensDay') && has(2019, 'TH', 'childrensDay'));
  // Berlin's 8 May: 2020 and 2025 only.
  assert.deepEqual([2019, 2020, 2021, 2025, 2030].map((y) => has(y, 'BE', 'liberation')), [false, true, false, true, false]);
  // The Day of Repentance: the Wednesday before 23 November.
  assert.deepEqual(
    [2024, 2025, 2027, 2028].map((y) => holidays(y, 'SN').find((h) => h.key === 'repentance').iso),
    ['2024-11-20', '2025-11-19', '2027-11-17', '2028-11-22'],
  );
});

const BW = { year: 2026, region: 'BW', workdays: [1, 2, 3, 4, 5], counted: [] };

test('Ascension 2026: Thursday 14 May, one leave day on Friday 15 May gives four days off', () => {
  const asc = bridges(BW).find((s) => s.holidays.some((h) => h.key === 'ascension') && s.leave.length === 1);
  assert.deepEqual(asc, {
    start: '2026-05-14',
    end: '2026-05-17',
    length: 4,
    leave: ['2026-05-15'],
    holidays: [holidays(2026, 'BW').find((h) => h.key === 'ascension')],
    ratio: 4,
  });
  // The best are 2026's four four-for-one bridges: after New Year, before Epiphany, after Ascension
  // and after Corpus Christi, in date order as they tie.
  const best = bridges(BW).filter((s) => s.ratio === 4).map((s) => s.leave.join());
  assert.deepEqual(best, ['2026-01-02', '2026-01-05', '2026-05-15', '2026-06-05']);
  assert.ok(bridges(BW).every((s, i, all) => i === 0 || all[i - 1].ratio >= s.ratio));
});

test('the plan spends the leave on the most days off in a row', () => {
  const two = plan(BW, 2);
  assert.deepEqual(two.stretches.map((s) => s.length), [4, 4]);
  assert.equal(two.used, 2);
  assert.equal(two.daysOff, 8);
  assert.equal(two.left, 0);
  // Easter: four days before Good Friday and four after Easter Monday join two weekends and the holidays.
  const easterBreak = bridges(BW).find((s) => s.start === '2026-03-28' && s.end === '2026-04-12');
  assert.equal(easterBreak.length, 16);
  assert.equal(easterBreak.leave.length, 8);
  // Plans never overlap, and never take more than they're given.
  for (const n of [1, 5, 10, 20, 30]) {
    const p = plan(BW, n);
    assert.ok(p.used <= n, `${n}`);
    const leave = p.stretches.flatMap((s) => s.leave);
    assert.equal(new Set(leave).size, leave.length);
    for (let i = 1; i < p.stretches.length; i++) assert.ok(p.stretches[i].start > p.stretches[i - 1].end);
    for (const iso of leave) assert.ok(iso.startsWith('2026'));
  }
  // More days never give fewer days off.
  let before = 0;
  for (let n = 0; n <= 30; n++) {
    const off = plan(BW, n).daysOff;
    assert.ok(off >= before, `${n}`);
    before = off;
  }
});

test('part-time, partial holidays, a range, New Year', () => {
  // Four days a week, Monday to Thursday: Friday is off anyway, so Ascension needs no leave at all.
  const part = { ...BW, workdays: [1, 2, 3, 4] };
  assert.ok(!bridges(part).some((s) => s.leave.includes('2026-05-15')));
  assert.ok(calendar(part).find((d) => d.iso === '2026-05-15').free);
  // Augsburg's Peace Festival counts only when someone says it's theirs.
  const by = { ...BW, region: 'BY' };
  const aug = (o) => calendar(o).find((d) => d.iso === '2026-08-08');
  assert.ok(aug(by).holiday && !aug(by).counts);
  const mine = { ...by, counted: [partialKey('BY', holidays(2026, 'BY').find((h) => h.key === 'peaceFestival'))] };
  assert.ok(aug(mine).counts);
  // Only between June and August.
  const summer = { ...BW, from: '2026-06-01', to: '2026-08-31' };
  for (const s of bridges(summer)) for (const iso of s.leave) assert.ok(iso >= '2026-06-01' && iso <= '2026-08-31');
  assert.equal(plan(summer, 1).stretches[0].start, '2026-06-04');
  // Between Christmas and New Year: 2026's leave days end on 31 December; the break goes on into 2027.
  const xmas = bridges(BW).find((s) => s.start <= '2026-12-25' && s.end >= '2027-01-01');
  assert.ok(xmas, 'a break across New Year');
  assert.ok(xmas.leave.every((iso) => iso.startsWith('2026')));
  assert.ok(xmas.end >= '2027-01-03');
});

test('the plan as an .ics: all-day events, one per run of leave days', () => {
  assert.deepEqual(runs(['2026-03-30', '2026-03-31', '2026-04-01', '2026-04-02', '2026-04-07', '2026-04-08']), [
    ['2026-03-30', '2026-04-02'],
    ['2026-04-07', '2026-04-08'],
  ]);
  const p = plan(BW, 2);
  const out = ics(p.stretches, { summary: 'Leave', describe: (s) => `${s.length} days off, ${s.start} to ${s.end}; bridge` }, new Date('2026-11-26T09:30:00Z'));
  assert.ok(out.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Fundus//Bridge days//EN\r\n'));
  assert.ok(out.endsWith('END:VCALENDAR\r\n'));
  assert.equal(out.split('BEGIN:VEVENT').length - 1, 2);
  assert.match(out, /DTSTART;VALUE=DATE:20260515\r\nDTEND;VALUE=DATE:20260516\r\n/);
  assert.match(out, /DTSTAMP:20261126T093000Z/);
  assert.match(out, /DESCRIPTION:4 days off\\, 2026-05-14 to 2026-05-17\\; bridge/);
  assert.ok(!/[^\r]\n/.test(out), 'CRLF only');
  // A long line folds at 75 octets.
  const long = ics(p.stretches, { summary: 'Urlaub '.repeat(20), describe: () => 'ä'.repeat(60) });
  for (const line of long.split('\r\n')) assert.ok(new TextEncoder().encode(line).length <= 75, line);
});

test('one list to tick: the plan in it, best first, the others stepping aside', () => {
  const { list, plan: p } = choices(BW, 10);
  // Every break of the plan is in the list, and the list holds twelve.
  assert.equal(list.length, 12);
  const keys = list.map(keyOf);
  for (const s of p.stretches) assert.ok(keys.includes(keyOf(s)), keyOf(s));
  assert.equal(new Set(keys).size, keys.length, 'no break twice');
  // Best first: days off per leave day, then the longer.
  for (let i = 1; i < list.length; i++) {
    const a = list[i - 1];
    const b = list[i];
    assert.ok(a.ratio > b.ratio || (a.ratio === b.ratio && a.length >= b.length), `${keyOf(a)} before ${keyOf(b)}`);
  }
  // The plan's breaks never overlap one another; the others that do say which ticked one they meet.
  for (const s of p.stretches) assert.equal(clash(s, p.stretches), undefined);
  const aside = list.filter((s) => clash(s, p.stretches));
  assert.ok(aside.length, 'some breaks step aside');
  for (const s of aside) assert.ok(overlaps(s, clash(s, p.stretches)));
  // Ascension's Friday and the long weekend from Thursday to Sunday around it share days.
  const asc = list.find((s) => s.leave.join() === '2026-05-15');
  assert.ok(overlaps(asc, { ...asc, start: '2026-05-17', end: '2026-05-24' }));
  assert.ok(!overlaps(asc, { ...asc, start: '2026-05-18', end: '2026-05-24' }));
  // A long plan keeps four more besides.
  const long = choices(BW, 60);
  assert.ok(long.list.length >= Math.max(12, long.plan.stretches.length + 4));
  // Nothing to plan: the bridges still come, nothing ticked.
  const none = choices(BW, 0);
  assert.equal(none.plan.stretches.length, 0);
  assert.equal(none.list.length, 12);
});

test('the ticks add up: used, days off, left or over', () => {
  const { plan: p, list } = choices(BW, 2);
  assert.deepEqual(tally(p.stretches, 2), { used: 2, daysOff: 8, breaks: 2, left: 0 });
  assert.deepEqual(tally([], 10), { used: 0, daysOff: 0, breaks: 0, left: 10 });
  const easterBreak = list.find((s) => s.start === '2026-03-28' && s.end === '2026-04-06') ?? bridges(BW).find((s) => s.start === '2026-03-28' && s.end === '2026-04-06');
  const t = tally([...p.stretches, easterBreak], 2);
  assert.equal(t.used, 6);
  assert.equal(t.left, -4, 'four over');
  assert.equal(t.daysOff, 18);
});

test('a break names its holidays short, once each', () => {
  const hs = holidays(2026, 'BW');
  const of = (...keys) => keys.map((k) => hs.find((h) => h.key === k));
  assert.deepEqual(named(of('goodFriday', 'easterMonday'), SHORT).map((n) => n.en), ['Easter']);
  assert.deepEqual(named(of('goodFriday'), SHORT).map((n) => n.de), ['Karfreitag']);
  assert.deepEqual(named(of('christmas', 'boxingDay', 'newYear'), SHORT).map((n) => n.en), ['Christmas', 'New Year']);
  assert.deepEqual(named(of('ascension'), SHORT).map((n) => n.de), ['Himmelfahrt']);
  assert.deepEqual(named([], SHORT), []);
  // Every holiday has a short name.
  for (const state of STATE_CODES) for (const h of holidays(2026, state)) assert.ok(SHORT[h.key], h.key);
});
