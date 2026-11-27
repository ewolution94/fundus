<!--
  F-510 Bridge days: a state and a year, the days of leave someone has (and the days they work),
  and back come the stretches where a holiday makes a few leave days a long break, best first; the
  plan that spends them on the most days off in a row, as text and as an .ics; the year's calendar
  with the leave under the highlighter, and the holidays. The state, the leave and the workdays
  are kept; the year starts at the next one from July on.
-->
<script lang="ts">
  import Seg from '../../components/kit/Seg.svelte';
  import Check from '../../components/kit/Check.svelte';
  import NumIn from '../../components/kit/NumIn.svelte';
  import CopyButton from '../../components/kit/CopyButton.svelte';
  import SaveButton from '../../components/kit/SaveButton.svelte';
  import SharedNote from '../../components/kit/SharedNote.svelte';
  import Receipt from '../../components/kit/Receipt.svelte';
  import Line from '../../components/kit/Line.svelte';
  import DateIn from '../dates/DateIn.svelte';
  import { words, locale, pick, t } from '../../lib/i18n.svelte.ts';
  import { remember } from '../../lib/memory.svelte.ts';
  import { shared, setShared } from '../../lib/settings.svelte.ts';
  import { parseNumber, formatNumber } from '../../lib/numbers.ts';
  import type { Tool } from '../../lib/catalog.ts';
  import { todayIn, asUtcDate, weekOf, toDays, fromDays, weekdayOfDays, daysInMonth, isoOf } from '../dates/dates.ts';
  import { holidays, partialKey, STATE_NAMES, FIRST_YEAR, LAST_YEAR, type Region, type Holiday } from './holidays.ts';
  import { bridges, plan, calendar, ics, runs, type Stretch } from './bridge.ts';

  let { tool }: { tool: Tool } = $props();

  const w = words({
    en: {
      state: 'State',
      year: 'Year',
      prev: 'Year before',
      next: 'Year after',
      leave: 'Leave days',
      leaveLabel: 'Leave days to plan',
      leaveUnit: 'days',
      work: 'Workdays',
      workLabel: 'The days you work',
      workNote: 'Part-time: switch off the days you don’t work; they count as free.',
      range: 'Only between',
      rangeOn: 'Leave only in part of the year',
      from: 'From',
      to: 'To',
      partial: 'Only in some places',
      partialHint: '{date} · {where}',
      weeks: 'Calendar weeks',
      iso: 'ISO, from Monday',
      us: 'US, from Sunday',
      nowIso: 'Every tool now counts ISO weeks from Monday',
      nowUs: 'Every tool now counts US weeks from Sunday',
      plan: 'The plan',
      'leaveN.one': '{n} leave day',
      'leaveN.other': '{n} leave days',
      'offN.one': '{n} day off',
      'offN.other': '{n} days off',
      offFor: '{off} for {leave}',
      total: 'Days off in a row',
      usedOf: '{used} of {of}',
      breaks: 'Breaks',
      'left.one': '{n} leave day left: no stretch takes just that. Add it to a break, or keep it.',
      'left.other': '{n} leave days left: no stretch takes just those. Add them to a break, or keep them.',
      none: 'No stretch fits: more leave days, or a wider range.',
      noLeave: 'Type how many leave days you have.',
      copyPlan: 'Copy the plan',
      saveIcs: 'Save to the calendar (.ics)',
      icsSummary: 'Leave',
      icsDescribe: '{off}, {span}. {why}',
      icsWhy: 'Thanks to {list}.',
      planTitle: 'Leave {year} · {state}',
      planTotal: '{off} for {leave}',
      planLine: '{span}: {off} for {leave} (leave {days})',
      bridges: 'Bridges',
      bridgesNote: 'days off per leave day',
      bridgesNone: 'No holiday falls on a workday where leave could join it.',
      inPlan: 'in the plan',
      ratio: '{r} ×',
      calendarTitle: 'The year',
      weekShort: 'Wk',
      keyHoliday: 'Holiday',
      keyPartial: 'Only in some places',
      keyLeave: 'Leave',
      keyOff: 'Free',
      holidays: 'Holidays',
      'holidaysN.one': '{n} public holiday',
      'holidaysN.other': '{n} public holidays',
      weekend: 'on a {day}',
      once: 'this year only',
      notCounted: 'not counted',
      rangeNote: 'The leave goes inside the year; a break can run on into the next.',
      sources: 'By the states’ holiday laws, 1995 to 2100. Easter by the Gregorian computus.',
    },
    de: {
      state: 'Bundesland',
      year: 'Jahr',
      prev: 'Jahr davor',
      next: 'Jahr danach',
      leave: 'Urlaubstage',
      leaveLabel: 'Urlaubstage zum Planen',
      leaveUnit: 'Tage',
      work: 'Arbeitstage',
      workLabel: 'Die Tage, an denen du arbeitest',
      workNote: 'Teilzeit: schalte die Tage aus, an denen du nicht arbeitest; sie zählen als frei.',
      range: 'Nur zwischen',
      rangeOn: 'Urlaub nur in einem Teil des Jahres',
      from: 'Von',
      to: 'Bis',
      partial: 'Nur an manchen Orten',
      partialHint: '{date} · {where}',
      weeks: 'Kalenderwochen',
      iso: 'ISO, ab Montag',
      us: 'US, ab Sonntag',
      nowIso: 'Jedes Werkzeug zählt jetzt ISO-Wochen ab Montag',
      nowUs: 'Jedes Werkzeug zählt jetzt US-Wochen ab Sonntag',
      plan: 'Der Plan',
      'leaveN.one': '{n} Urlaubstag',
      'leaveN.other': '{n} Urlaubstage',
      'offN.one': '{n} Tag frei',
      'offN.other': '{n} Tage frei',
      offFor: '{off} für {leave}',
      total: 'Freie Tage am Stück',
      usedOf: '{used} von {of}',
      breaks: 'Pausen',
      'left.one': '{n} Urlaubstag übrig: keine Strecke braucht genau den. Häng ihn an eine Pause, oder heb ihn auf.',
      'left.other': '{n} Urlaubstage übrig: keine Strecke braucht genau die. Häng sie an eine Pause, oder heb sie auf.',
      none: 'Keine Strecke passt: mehr Urlaubstage oder ein weiterer Zeitraum.',
      noLeave: 'Gib ein, wie viele Urlaubstage du hast.',
      copyPlan: 'Plan kopieren',
      saveIcs: 'In den Kalender (.ics)',
      icsSummary: 'Urlaub',
      icsDescribe: '{off}, {span}. {why}',
      icsWhy: 'Dank {list}.',
      planTitle: 'Urlaub {year} · {state}',
      planTotal: '{off} für {leave}',
      planLine: '{span}: {off} für {leave} (Urlaub {days})',
      bridges: 'Brückentage',
      bridgesNote: 'freie Tage pro Urlaubstag',
      bridgesNone: 'Kein Feiertag fällt auf einen Arbeitstag, an den Urlaub anschließen könnte.',
      inPlan: 'im Plan',
      ratio: '{r} ×',
      calendarTitle: 'Das Jahr',
      weekShort: 'KW',
      keyHoliday: 'Feiertag',
      keyPartial: 'Nur an manchen Orten',
      keyLeave: 'Urlaub',
      keyOff: 'Frei',
      holidays: 'Feiertage',
      'holidaysN.one': '{n} gesetzlicher Feiertag',
      'holidaysN.other': '{n} gesetzliche Feiertage',
      weekend: 'an einem {day}',
      once: 'nur in diesem Jahr',
      notCounted: 'nicht gezählt',
      rangeNote: 'Der Urlaub liegt im Jahr; eine Pause kann ins nächste reichen.',
      sources: 'Nach den Feiertagsgesetzen der Länder, 1995 bis 2100. Ostern nach der gregorianischen Osterformel.',
    },
  });

  const REGIONS = Object.keys(STATE_NAMES) as Region[];
  const o = remember('bridge', { region: 'DE' as string, leave: '10', workdays: [1, 2, 3, 4, 5] as number[], counted: [] as string[], ranged: false });
  if (!REGIONS.includes(o.region as Region)) o.region = 'DE';
  const region = $derived(o.region as Region);

  // The year: this one until June, from July the next, the one people plan.
  const today = todayIn(shared.homeZone);
  let year = $state(Number(today.slice(0, 4)) + (Number(today.slice(5, 7)) >= 7 ? 1 : 0));
  let from = $state('');
  let to = $state('');

  const budget = $derived(Math.max(0, Math.min(60, Math.floor(parseNumber(o.leave) || 0))));
  const workdays = $derived([...o.workdays].filter((d) => d >= 1 && d <= 7).sort());
  const opts = $derived({
    year,
    region,
    workdays,
    counted: o.counted,
    from: o.ranged && from.startsWith(String(year)) ? from : undefined,
    to: o.ranged && to.startsWith(String(year)) ? to : undefined,
  });

  const list = $derived(holidays(year, region));
  const best = $derived(bridges(opts).slice(0, 12));
  const p = $derived(budget ? plan(opts, budget) : null);
  const days = $derived(calendar(opts));
  const byIso = $derived(new Map(days.map((d) => [d.iso, d])));
  const leaveSet = $derived(new Set(p?.stretches.flatMap((s) => s.leave) ?? []));
  const breakSet = $derived.by(() => {
    const set = new Set<string>();
    for (const s of p?.stretches ?? []) for (let n = toDays(s.start); n <= toDays(s.end); n++) set.add(fromDays(n));
    return set;
  });
  const key = (s: Stretch) => s.leave.join();
  const planned = $derived(new Set(p?.stretches.map(key) ?? []));

  // Words for dates and counts.
  const fmt = $derived({
    day: new Intl.DateTimeFormat(locale(), { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }),
    long: new Intl.DateTimeFormat(locale(), { weekday: 'long', timeZone: 'UTC' }),
    month: new Intl.DateTimeFormat(locale(), { month: 'long', timeZone: 'UTC' }),
    short: new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short', timeZone: 'UTC' }),
    wd: new Intl.DateTimeFormat(locale(), { weekday: 'short', timeZone: 'UTC' }),
  });
  const day = (iso: string) => fmt.day.format(asUtcDate(iso));
  const span = (a: string, z: string) => (a === z ? day(a) : `${day(a)} – ${day(z)}`);
  const off = (n: number) => w('offN', { n });
  const lv = (n: number) => w('leaveN', { n });
  const name = (h: Holiday) => pick(h);
  const ratio = (r: number) => w('ratio', { r: formatNumber(r, shared.decimal, { min: 1, max: 1 }) });
  const leaveRuns = (s: Stretch) => runs(s.leave).map(([a, z]) => span(a, z)).join(', ');
  const stateName = $derived(pick(STATE_NAMES[region]));

  const text = $derived.by(() => {
    if (!p?.stretches.length) return '';
    const lines = [w('planTitle', { year, state: stateName }), w('planTotal', { off: off(p.daysOff), leave: lv(p.used) }), ''];
    for (const s of p.stretches) lines.push(w('planLine', { span: span(s.start, s.end), off: off(s.length), leave: lv(s.leave.length), days: leaveRuns(s) }));
    return lines.join('\n');
  });

  const outputs = $derived(
    p?.stretches.length
      ? [
          {
            blob: new Blob(
              [
                ics(p.stretches, {
                  summary: w('icsSummary'),
                  describe: (s) =>
                    w('icsDescribe', {
                      off: off(s.length),
                      span: span(s.start, s.end),
                      why: s.holidays.length ? w('icsWhy', { list: [...new Set(s.holidays.map(name))].join(', ') }) : '',
                    }).trim(),
                }),
              ],
              { type: 'text/calendar;charset=utf-8' },
            ),
            name: `${locale() === 'de' ? 'urlaub' : 'leave'}-${year}-${region.toLowerCase()}.ics`,
          },
        ]
      : null,
  );

  // The calendar: weeks in rows, from Monday (ISO) or Sunday (US).
  const weekdays = $derived.by(() => {
    // 2024-01-01 was a Monday.
    const order = shared.week === 'us' ? [7, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6, 7];
    return order.map((d) => ({ d, label: fmt.wd.format(asUtcDate(fromDays(toDays('2024-01-01') + d - 1))) }));
  });

  interface Cell {
    iso: string;
    d: number;
  }

  const months = $derived.by(() => {
    const first = shared.week === 'us' ? 7 : 1;
    return Array.from({ length: 12 }, (_, i) => {
      const m = i + 1;
      const start = toDays(isoOf({ y: year, m, d: 1 }));
      const end = start + daysInMonth(year, m) - 1;
      const lead = (weekdayOfDays(start) - first + 7) % 7;
      const rows: { week: number; cells: (Cell | null)[] }[] = [];
      for (let n = start - lead; n <= end; n += 7) {
        const cells: (Cell | null)[] = [];
        for (let k = 0; k < 7; k++) {
          const dn = n + k;
          cells.push(dn < start || dn > end ? null : { iso: fromDays(dn), d: dn - start + 1 });
        }
        // ISO weeks by their Monday; US weeks by their Saturday, so the week of 1 January is week 1.
        const wk = weekOf(fromDays(shared.week === 'us' ? n + 6 : n), shared.week);
        rows.push({ week: wk?.week ?? 0, cells });
      }
      return { m, name: fmt.month.format(asUtcDate(isoOf({ y: year, m, d: 1 }))), rows };
    });
  });

  function cellClass(iso: string) {
    const d = byIso.get(iso);
    if (!d) return '';
    return [
      !workdays.includes(d.wd) && 'off',
      d.holiday && d.counts && 'hol',
      d.holiday && !d.counts && 'part',
      leaveSet.has(iso) && 'leave',
      breakSet.has(iso) && !leaveSet.has(iso) && 'brk',
    ]
      .filter(Boolean)
      .join(' ');
  }

  const WEEK = [1, 2, 3, 4, 5, 6, 7];
  function toggleDay(d: number) {
    o.workdays = o.workdays.includes(d) ? o.workdays.filter((x) => x !== d) : [...o.workdays, d].sort();
  }

  const partials = $derived(list.filter((h) => h.partial));
  function toggleCounted(h: Holiday, on: boolean) {
    const k = partialKey(region, h);
    o.counted = on ? [...o.counted.filter((x) => x !== k), k] : o.counted.filter((x) => x !== k);
  }

  function setWeek(v: 'iso' | 'us') {
    setShared('week', v, v === 'iso' ? w('nowIso') : w('nowUs'), t('tool.undo'));
  }

  const regionOptions = $derived(
    REGIONS.map((r) => ({ value: r, label: pick(STATE_NAMES[r]) })).sort((a, b) => (a.value === 'DE' ? -1 : b.value === 'DE' ? 1 : a.label.localeCompare(b.label, locale()))),
  );
</script>

<div class="cols">
  <dl class="spec">
    <div>
      <dt><label for="bridge-state">{w('state')}</label></dt>
      <dd>
        <select id="bridge-state" class="field" value={region} onchange={(e) => (o.region = e.currentTarget.value)}>
          {#each regionOptions as r (r.value)}<option value={r.value}>{r.label}</option>{/each}
        </select>
      </dd>
    </div>
    <div>
      <dt>{w('year')}</dt>
      <dd>
        <div class="year">
          <button type="button" class="btn small" aria-label={w('prev')} disabled={year <= FIRST_YEAR} onclick={() => (year = Math.max(FIRST_YEAR, year - 1))}>‹</button>
          <output class="big" aria-live="polite">{year}</output>
          <button type="button" class="btn small" aria-label={w('next')} disabled={year >= LAST_YEAR} onclick={() => (year = Math.min(LAST_YEAR, year + 1))}>›</button>
        </div>
      </dd>
    </div>
    <div>
      <dt>{w('leave')}</dt>
      <dd>
        <NumIn id="bridge-leave" value={o.leave} label={w('leaveLabel')} unit={w('leaveUnit')} inputmode="numeric" width="160px" oninput={(v) => (o.leave = v)} />
      </dd>
    </div>
    <div>
      <dt>{w('work')}</dt>
      <dd>
        <div class="days" role="group" aria-label={w('workLabel')}>
          {#each WEEK as d (d)}
            <button type="button" class="day" aria-pressed={o.workdays.includes(d)} onclick={() => toggleDay(d)}>{fmt.wd.format(asUtcDate(fromDays(toDays('2024-01-01') + d - 1)))}</button>
          {/each}
        </div>
        <span class="note">{w('workNote')}</span>
      </dd>
    </div>
    <div>
      <dt>{w('range')}</dt>
      <dd>
        <Check checked={o.ranged} label={w('rangeOn')} onchange={(v) => (o.ranged = v)} />
        {#if o.ranged}
          <div class="between">
            <span class="label">{w('from')}</span>
            <DateIn value={from} label={w('from')} oninput={(v) => (from = v)} />
            <span class="label">{w('to')}</span>
            <DateIn value={to} label={w('to')} oninput={(v) => (to = v)} />
          </div>
          <span class="note">{w('rangeNote')}</span>
        {/if}
      </dd>
    </div>
    {#if partials.length}
      <div>
        <dt>{w('partial')}</dt>
        <dd>
          {#each partials as h (h.key)}
            <Check checked={o.counted.includes(partialKey(region, h))} label={name(h)} hint={w('partialHint', { date: day(h.iso), where: pick(h.partial!) })} onchange={(v) => toggleCounted(h, v)} />
          {/each}
        </dd>
      </div>
    {/if}
    <div>
      <dt>{w('weeks')}</dt>
      <dd>
        <Seg
          label={w('weeks')}
          value={shared.week}
          options={[
            { value: 'iso', label: w('iso') },
            { value: 'us', label: w('us') },
          ]}
          onchange={setWeek}
        />
        <SharedNote chip="numbers" />
      </dd>
    </div>
  </dl>

  <div class="stack">
    {#if !budget}
      <p class="note">{w('noLeave')}</p>
    {:else if p && !p.stretches.length}
      <p class="note">{w('none')}</p>
    {:else if p}
      <Receipt title={w('plan')} aside={String(year)}>
        <Line label={w('total')} value={String(p.daysOff)} copy={null} hl total />
        <Line label={w('leave')} value={w('usedOf', { used: p.used, of: budget })} copy={null} />
        <Line label={w('breaks')} value={String(p.stretches.length)} copy={null} />
      </Receipt>
      <ol class="best plan" aria-label={w('plan')}>
        {#each p.stretches as s (key(s))}
          <li>
            <span class="what">
              <b>{span(s.start, s.end)}</b>
              <small>{w('offFor', { off: off(s.length), leave: lv(s.leave.length) })}: {leaveRuns(s)}</small>
            </span>
          </li>
        {/each}
      </ol>
      {#if p.left}<p class="note">{w('left', { n: p.left })}</p>{/if}
      <div class="acts">
        <CopyButton text={text} variant="button" label={w('copyPlan')} />
      </div>
      <SaveButton {outputs} label={w('saveIcs')} tool={tool.id} />
    {/if}
  </div>

  <section class="wide stack" aria-label={w('calendarTitle')}>
    <h2 class="h">
      {w('calendarTitle')} {year}
      <em class="key">
        <span><i class="sw leave"></i>{w('keyLeave')}</span>
        <span><i class="sw hol"></i>{w('keyHoliday')}</span>
        {#if partials.length}<span><i class="sw part"></i>{w('keyPartial')}</span>{/if}
        <span><i class="sw off"></i>{w('keyOff')}</span>
      </em>
    </h2>
    <div class="months" data-out="calendar">
      {#each months as month (month.m)}
        <table class="month">
          <caption>{month.name}</caption>
          <thead>
            <tr>
              <th scope="col" class="wk"><abbr title={w('weeks')}>{w('weekShort')}</abbr></th>
              {#each weekdays as wd (wd.d)}<th scope="col">{wd.label.slice(0, 2)}</th>{/each}
            </tr>
          </thead>
          <tbody>
            {#each month.rows as row, r (r)}
              <tr>
                <td class="wk">{row.week}</td>
                {#each row.cells as cell, c (c)}
                  {#if cell}
                    {@const h = byIso.get(cell.iso)?.holiday}
                    <td class={cellClass(cell.iso)} data-iso={cell.iso} title={h ? name(h) : undefined}>
                      <span>{cell.d}</span>{#if h}<span class="sr"> {name(h)}</span>{/if}{#if leaveSet.has(cell.iso)}<span class="sr"> {w('keyLeave')}</span>{/if}
                    </td>
                  {:else}
                    <td class="pad"></td>
                  {/if}
                {/each}
              </tr>
            {/each}
          </tbody>
        </table>
      {/each}
    </div>
  </section>

  <section class="stack" aria-label={w('bridges')}>
    <h2 class="h">{w('bridges')} <em>{w('bridgesNote')}</em></h2>
    {#if best.length}
      <ol class="best">
        {#each best as s (key(s))}
          <li>
            <span class="r">{ratio(s.ratio)}</span>
            <span class="what">
              <b>{span(s.start, s.end)}</b>
              <small>{off(s.length)} · {lv(s.leave.length)}: {leaveRuns(s)} · {[...new Set(s.holidays.map(name))].join(', ')}</small>
            </span>
            {#if planned.has(key(s))}<span class="tag">{w('inPlan')}</span>{/if}
          </li>
        {/each}
      </ol>
    {:else}
      <p class="note">{w('bridgesNone')}</p>
    {/if}
  </section>

  <section class="stack" aria-label={w('holidays')}>
    <h2 class="h">{w('holidays')} <em>{w('holidaysN', { n: list.filter((h) => !h.partial || o.counted.includes(partialKey(region, h))).length })}</em></h2>
    <ul class="hols">
      {#each list as h (h.key)}
        {@const d = byIso.get(h.iso)}
        <li class:muted={h.partial && !o.counted.includes(partialKey(region, h))}>
          <span class="when">{day(h.iso)}</span>
          <span class="what">
            {name(h)}
            {#if h.partial}<small>{pick(h.partial)}{o.counted.includes(partialKey(region, h)) ? '' : ` · ${w('notCounted')}`}</small>{/if}
            {#if h.once}<small>{w('once')}</small>{/if}
            {#if d && !workdays.includes(d.wd)}<small>{w('weekend', { day: fmt.long.format(asUtcDate(h.iso)) })}</small>{/if}
          </span>
        </li>
      {/each}
    </ul>
    <p class="note">{w('sources')}</p>
  </section>
</div>

<style>
  .year {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .year output {
    min-width: 3.2ch;
    text-align: center;
    font-variant-numeric: tabular-nums;
  }

  .days {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin-bottom: 6px;
  }

  .day {
    min-width: 44px;
    min-height: 40px;
    padding: 0 6px;
    border: 1.5px solid var(--ink);
    font: 600 13px/1 var(--sans);
    color: var(--ink);
    background: var(--card);
  }

  .day[aria-pressed='true'] {
    background: var(--ink);
    color: var(--bg);
  }

  /* Not .range: that's the slider's, in app.css. */
  .between {
    display: grid;
    grid-template-columns: auto 1fr;
    align-items: center;
    gap: 8px 12px;
    margin: 8px 0 4px;
  }

  .acts {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  .h .key {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 12px;
  }

  .key span {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }

  .sw {
    display: inline-block;
    width: 12px;
    height: 12px;
    border: 1px solid var(--rule);
  }

  .sw.leave {
    background: var(--mark);
    border-color: var(--mark);
  }

  .sw.hol {
    border: 1.5px solid var(--ink);
  }

  .sw.part {
    border: 1.5px dashed var(--ink);
  }

  .sw.off {
    background: var(--sunk);
  }

  .months {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 18px 14px;
  }

  @media (min-width: 760px) {
    .months {
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 22px 20px;
    }
  }

  @media (min-width: 1100px) {
    .months {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
  }

  .month {
    width: 100%;
    border-collapse: separate;
    border-spacing: 1px;
    table-layout: fixed;
    font: 500 11px/1 var(--mono);
    font-variant-numeric: tabular-nums;
  }

  .month caption {
    text-align: left;
    font: 700 13px/1.2 var(--sans);
    padding: 0 0 6px;
    border-bottom: 1px solid var(--ink);
    margin-bottom: 4px;
  }

  .month th {
    font-weight: 600;
    color: var(--ink-2);
    padding: 4px 0;
    text-align: center;
  }

  .month td {
    text-align: center;
    height: 22px;
    padding: 0;
    color: var(--ink);
  }

  @media (min-width: 760px) {
    .month {
      font-size: 12px;
    }

    .month td {
      height: 26px;
    }
  }

  .month .wk {
    color: var(--ink-2);
    font-size: 9px;
    width: 14%;
  }

  .month abbr {
    text-decoration: none;
  }

  .month td.off {
    background: var(--sunk);
    color: var(--ink-2);
  }

  .month td.hol {
    box-shadow: inset 0 0 0 1.5px var(--ink);
    font-weight: 800;
    color: var(--ink);
  }

  .month td.part {
    outline: 1.5px dashed var(--ink);
    outline-offset: -2px;
  }

  /* The one yellow: the leave to take. */
  .month td.leave {
    background: var(--mark);
    color: var(--mark-ink);
    font-weight: 800;
  }

  /* The rest of a planned break: a line under it, so the break reads as one. */
  .month td.brk {
    text-decoration: underline;
    text-decoration-thickness: 2px;
    text-underline-offset: 3px;
  }

  .best,
  .hols {
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .best li,
  .hols li {
    display: grid;
    grid-template-columns: 4.2em 1fr auto;
    gap: 12px;
    align-items: baseline;
    padding: 9px 0;
    border-bottom: 1px dashed var(--rule);
    min-width: 0;
  }

  .hols li {
    grid-template-columns: 8.5em 1fr;
  }

  .plan li {
    grid-template-columns: 1fr;
  }

  .best li:last-child,
  .hols li:last-child {
    border-bottom: 0;
  }

  .r {
    font: 800 17px/1 var(--mono);
    letter-spacing: -0.02em;
  }

  .what {
    display: grid;
    gap: 3px;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .what small {
    color: var(--ink-2);
    font-size: 12px;
  }

  .when {
    font: 500 12px/1.4 var(--mono);
  }

  .muted {
    color: var(--ink-2);
  }

  .tag {
    font: 600 10px/1 var(--mono);
    text-transform: uppercase;
    padding: 3px 6px;
    border: 1px solid var(--ink);
    white-space: nowrap;
  }
</style>
