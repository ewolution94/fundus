<!--
  F-510 Bridge days: a state and a year, the days of leave someone has (and the days they work),
  and back comes one list of breaks, best first (days off per leave day): the ones ticked are the
  plan. The planner ticks the best combination for the leave days; a tick or an untick changes it,
  and a break that overlaps a ticked one steps aside (shown, not tickable, with what it overlaps).
  The line on top, Copy and the .ics follow the ticks; the year's calendar (the ticked leave under
  the highlighter) and the holidays fold below. The state, the leave, the workdays and the folds
  are kept; the year starts at the next one from July on.
-->
<script lang="ts">
  import { Check as Tick, ChevronDown } from '@lucide/svelte';
  import Seg from '../../components/kit/Seg.svelte';
  import Check from '../../components/kit/Check.svelte';
  import NumIn from '../../components/kit/NumIn.svelte';
  import CopyButton from '../../components/kit/CopyButton.svelte';
  import SaveButton from '../../components/kit/SaveButton.svelte';
  import SharedNote from '../../components/kit/SharedNote.svelte';
  import DateIn from '../dates/DateIn.svelte';
  import { words, locale, pick, t } from '../../lib/i18n.svelte.ts';
  import { remember } from '../../lib/memory.svelte.ts';
  import { shared, setShared } from '../../lib/settings.svelte.ts';
  import { parseNumber, formatNumber } from '../../lib/numbers.ts';
  import type { Tool } from '../../lib/catalog.ts';
  import { todayIn, asUtcDate, weekOf, toDays, fromDays, weekdayOfDays, daysInMonth, isoOf } from '../dates/dates.ts';
  import { holidays, partialKey, STATE_NAMES, SHORT, FIRST_YEAR, LAST_YEAR, type Region, type Holiday } from './holidays.ts';
  import { choices, calendar, ics, runs, keyOf, clash, tally, named, type Stretch } from './bridge.ts';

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
      leaveMax: '{n} at most: planning {n}.',
      work: 'Workdays',
      workLabel: 'The days you work',
      range: 'Only between',
      rangeOn: 'Only part of the year',
      from: 'From',
      to: 'To',
      partial: 'Only in some places',
      partialHint: '{date} · {where}',
      weeks: 'Calendar weeks',
      iso: 'ISO, from Monday',
      us: 'US, from Sunday',
      nowIso: 'Every tool now counts ISO weeks from Monday',
      nowUs: 'Every tool now counts US weeks from Sunday',
      breaks: 'Breaks',
      'leaveN.one': '{n} leave day',
      'leaveN.other': '{n} leave days',
      'offN.one': '{n} day off',
      'offN.other': '{n} days off',
      'breaksN.one': '{n} break',
      'breaksN.other': '{n} breaks',
      sumFor: 'for {leave} in {breaks}',
      left: '{n} left',
      over: '{n} more than your {of}',
      noneTicked: 'Tick the breaks you want.',
      noLeave: 'Type how many leave days you have.',
      take: 'take {days}',
      overlaps: 'overlaps {span}',
      ratio: '{r}×',
      ratioLong: 'days off per leave day',
      none: 'No holiday falls on a workday where leave could join it.',
      copyPlan: 'Copy the plan',
      saveIcs: 'Save to the calendar (.ics)',
      icsSummary: 'Leave',
      icsDescribe: '{off}, {span}. {why}',
      icsWhy: 'Thanks to {list}.',
      planTitle: 'Leave {year} · {state}',
      planTotal: '{off} for {leave}',
      planLine: '{span}: {off} for {leave} (leave {days})',
      calendarTitle: 'The year {year}',
      weekShort: 'Wk',
      keyHoliday: 'Holiday',
      keyPartial: 'Only in some places',
      keyLeave: 'Leave',
      keyOff: 'Free',
      holidays: 'Holidays ({n})',
      weekend: 'on a {day}',
      once: 'this year only',
      notCounted: 'not counted',
      sources: 'By the states’ holiday laws, 1995 to 2100.',
    },
    de: {
      state: 'Bundesland',
      year: 'Jahr',
      prev: 'Jahr davor',
      next: 'Jahr danach',
      leave: 'Urlaubstage',
      leaveLabel: 'Urlaubstage zum Planen',
      leaveUnit: 'Tage',
      leaveMax: 'Höchstens {n}: geplant mit {n}.',
      work: 'Arbeitstage',
      workLabel: 'Die Tage, an denen du arbeitest',
      range: 'Nur zwischen',
      rangeOn: 'Nur ein Teil des Jahres',
      from: 'Von',
      to: 'Bis',
      partial: 'Nur an manchen Orten',
      partialHint: '{date} · {where}',
      weeks: 'Kalenderwochen',
      iso: 'ISO, ab Montag',
      us: 'US, ab Sonntag',
      nowIso: 'Jedes Werkzeug zählt jetzt ISO-Wochen ab Montag',
      nowUs: 'Jedes Werkzeug zählt jetzt US-Wochen ab Sonntag',
      breaks: 'Blöcke',
      'leaveN.one': '{n} Urlaubstag',
      'leaveN.other': '{n} Urlaubstage',
      'offN.one': '{n} Tag frei',
      'offN.other': '{n} Tage frei',
      'breaksN.one': '{n} Block',
      'breaksN.other': '{n} Blöcken',
      sumFor: 'für {leave} in {breaks}',
      left: '{n} übrig',
      over: '{n} mehr als deine {of}',
      noneTicked: 'Hak die Blöcke an, die du nehmen willst.',
      noLeave: 'Gib ein, wie viele Urlaubstage du hast.',
      take: 'nimm {days}',
      overlaps: 'überschneidet sich mit {span}',
      ratio: '{r}×',
      ratioLong: 'freie Tage pro Urlaubstag',
      none: 'Kein Feiertag fällt auf einen Arbeitstag, an den Urlaub anschließen könnte.',
      copyPlan: 'Plan kopieren',
      saveIcs: 'In den Kalender (.ics)',
      icsSummary: 'Urlaub',
      icsDescribe: '{off}, {span}. {why}',
      icsWhy: 'Dank {list}.',
      planTitle: 'Urlaub {year} · {state}',
      planTotal: '{off} für {leave}',
      planLine: '{span}: {off} für {leave} (Urlaub {days})',
      calendarTitle: 'Das Jahr {year}',
      weekShort: 'KW',
      keyHoliday: 'Feiertag',
      keyPartial: 'Nur an manchen Orten',
      keyLeave: 'Urlaub',
      keyOff: 'Frei',
      holidays: 'Feiertage ({n})',
      weekend: 'an einem {day}',
      once: 'nur in diesem Jahr',
      notCounted: 'nicht gezählt',
      sources: 'Nach den Feiertagsgesetzen der Länder, 1995 bis 2100.',
    },
  });

  const REGIONS = Object.keys(STATE_NAMES) as Region[];
  const o = remember('bridge', {
    region: 'DE' as string,
    leave: '10',
    workdays: [1, 2, 3, 4, 5] as number[],
    counted: [] as string[],
    ranged: false,
    yearOpen: false,
    holsOpen: false,
  });
  if (!REGIONS.includes(o.region as Region)) o.region = 'DE';
  const region = $derived(o.region as Region);

  // The year: this one until June, from July the next, the one people plan.
  const today = todayIn(shared.homeZone);
  let year = $state(Number(today.slice(0, 4)) + (Number(today.slice(5, 7)) >= 7 ? 1 : 0));
  let from = $state('');
  let to = $state('');

  /** More leave than this is nobody's year (and the planner's table grows with it). */
  const MAX_LEAVE = 60;
  const typedLeave = $derived(parseNumber(o.leave));
  const budget = $derived(Math.max(0, Math.min(MAX_LEAVE, Math.floor(typedLeave || 0))));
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
  const counted = $derived(list.filter((h) => !h.partial || o.counted.includes(partialKey(region, h))));
  const offer = $derived(choices(opts, budget));

  // The ticks: the planner's until someone changes one; a new state, year, budget … starts over.
  const asked = $derived(JSON.stringify([opts, budget]));
  let picked = $state<{ for: string; keys: string[] } | null>(null);
  const tickedKeys = $derived(picked && picked.for === asked ? picked.keys : offer.plan.stretches.map(keyOf));
  const ticked = $derived(offer.list.filter((s) => tickedKeys.includes(keyOf(s))).sort((a, b) => (a.start < b.start ? -1 : 1)));
  const sum = $derived(tally(ticked, budget));

  function tick(s: Stretch, on: boolean) {
    const keys = tickedKeys.filter((k) => k !== keyOf(s));
    picked = { for: asked, keys: on ? [...keys, keyOf(s)] : keys };
  }

  const days = $derived(calendar(opts));
  const byIso = $derived(new Map(days.map((d) => [d.iso, d])));
  const leaveSet = $derived(new Set(ticked.flatMap((s) => s.leave)));
  const breakSet = $derived.by(() => {
    const set = new Set<string>();
    for (const s of ticked) for (let n = toDays(s.start); n <= toDays(s.end); n++) set.add(fromDays(n));
    return set;
  });

  // Words for dates and counts.
  const fmt = $derived({
    day: new Intl.DateTimeFormat(locale(), { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }),
    long: new Intl.DateTimeFormat(locale(), { weekday: 'long', timeZone: 'UTC' }),
    month: new Intl.DateTimeFormat(locale(), { month: 'long', timeZone: 'UTC' }),
    short: new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short', timeZone: 'UTC' }),
    wd: new Intl.DateTimeFormat(locale(), { weekday: 'short', timeZone: 'UTC' }),
  });
  const day = (iso: string) => fmt.day.format(asUtcDate(iso));
  /** "May 14 – 17", "Mar 30 – Apr 2", "Dec 24 – Jan 3": short, the year left out. */
  function span(a: string, z: string) {
    if (a === z) return fmt.short.format(asUtcDate(a));
    if (a.slice(0, 4) === z.slice(0, 4) && 'formatRange' in fmt.short) return fmt.short.formatRange(asUtcDate(a), asUtcDate(z));
    return `${fmt.short.format(asUtcDate(a))} – ${fmt.short.format(asUtcDate(z))}`;
  }
  const off = (n: number) => w('offN', { n });
  const lv = (n: number) => w('leaveN', { n });
  const name = (h: Holiday) => pick(h);
  const ratio = (r: number) => w('ratio', { r: formatNumber(r, shared.decimal, { min: 1, max: 1 }) });
  const leaveRuns = (s: Stretch) => runs(s.leave).map(([a, z]) => span(a, z)).join(', ');
  const takes = (s: Stretch) => [w('take', { days: leaveRuns(s) }), lv(s.leave.length), named(s.holidays, SHORT).map(pick).join(', ')].filter(Boolean).join(' · ');
  const stateName = $derived(pick(STATE_NAMES[region]));

  const text = $derived.by(() => {
    if (!ticked.length) return '';
    const lines = [w('planTitle', { year, state: stateName }), w('planTotal', { off: off(sum.daysOff), leave: lv(sum.used) }), ''];
    for (const s of ticked) lines.push(w('planLine', { span: span(s.start, s.end), off: off(s.length), leave: lv(s.leave.length), days: leaveRuns(s) }));
    return lines.join('\n');
  });

  const outputs = $derived(
    ticked.length
      ? [
          {
            blob: new Blob(
              [
                ics(ticked, {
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
    if (!o.yearOpen) return [];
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

  // The week, Monday first, in two letters ("Mo", "Di") with the whole name for screen readers.
  const WEEK = $derived(
    [1, 2, 3, 4, 5, 6, 7].map((d) => {
      const date = asUtcDate(fromDays(toDays('2024-01-01') + d - 1));
      return { d, short: fmt.wd.format(date).slice(0, 2), long: fmt.long.format(date) };
    }),
  );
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

<div class="cols bridge">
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
        {#if typedLeave > MAX_LEAVE}<span class="note">{w('leaveMax', { n: MAX_LEAVE })}</span>{/if}
      </dd>
    </div>
    <div>
      <dt>{w('work')}</dt>
      <dd>
        <div class="days" role="group" aria-label={w('workLabel')}>
          {#each WEEK as d (d.d)}
            <button type="button" class="day" aria-pressed={o.workdays.includes(d.d)} aria-label={d.long} title={d.long} onclick={() => toggleDay(d.d)}>{d.short}</button>
          {/each}
        </div>
      </dd>
    </div>
    <div>
      <dt>{w('range')}</dt>
      <dd>
        <Check checked={o.ranged} label={w('rangeOn')} onchange={(v) => (o.ranged = v)} />
        {#if o.ranged}
          <!-- Not .range: that's the slider's, in app.css. -->
          <div class="between">
            <span class="label">{w('from')}</span>
            <DateIn value={from} label={w('from')} oninput={(v) => (from = v)} />
            <span class="label">{w('to')}</span>
            <DateIn value={to} label={w('to')} oninput={(v) => (to = v)} />
          </div>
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
  </dl>

  <section class="stack plan" aria-label={w('breaks')}>
    <p class="sum" aria-live="polite">
      {#if ticked.length}
        <span class="hl">{off(sum.daysOff)}</span>
        {w('sumFor', { leave: lv(sum.used), breaks: w('breaksN', { n: sum.breaks }) })}{#if budget && sum.left > 0}<span class="rest">{` · ${w('left', { n: sum.left })}`}</span>{:else if budget && sum.left < 0}<span class="rest over">{` · ${w('over', { n: -sum.left, of: budget })}`}</span>{/if}
      {:else}
        <span class="quiet">{budget ? w('noneTicked') : w('noLeave')}</span>
      {/if}
    </p>
    {#if offer.list.length}
      <ul class="breaks">
        {#each offer.list as s (keyOf(s))}
          {@const on = tickedKeys.includes(keyOf(s))}
          {@const hit = on ? undefined : clash(s, ticked)}
          <li class:on class:aside={!!hit} data-break={keyOf(s)}>
            <label>
              <input class="sr" type="checkbox" checked={on} disabled={!!hit} onchange={(e) => tick(s, e.currentTarget.checked)} />
              <span class="tick" aria-hidden="true"><Tick /></span>
              <span class="txt">
                <span class="first">
                  <b>{span(s.start, s.end)}</b>
                  <span class="fig">
                    <span class="len">{off(s.length)}</span>
                    <span class="chip" title={w('ratioLong')}>{ratio(s.ratio)}<span class="sr"> {w('ratioLong')}</span></span>
                  </span>
                </span>
                <small>{hit ? w('overlaps', { span: span(hit.start, hit.end) }) : takes(s)}</small>
              </span>
            </label>
          </li>
        {/each}
      </ul>
      {#if ticked.length}
        <div class="acts">
          <CopyButton text={text} variant="button" label={w('copyPlan')} />
        </div>
      {/if}
      <SaveButton {outputs} label={w('saveIcs')} tool={tool.id} />
    {:else}
      <p class="note">{w('none')}</p>
    {/if}
  </section>

  <div class="folds">
    <div class="openers">
      <button type="button" class="opener" aria-expanded={o.yearOpen} aria-controls="bridge-year" onclick={() => (o.yearOpen = !o.yearOpen)}>
        <span class="label">{w('calendarTitle', { year })}</span>
        <ChevronDown aria-hidden="true" />
      </button>
      <button type="button" class="opener" aria-expanded={o.holsOpen} aria-controls="bridge-holidays" onclick={() => (o.holsOpen = !o.holsOpen)}>
        <span class="label">{w('holidays', { n: counted.length })}</span>
        <ChevronDown aria-hidden="true" />
      </button>
    </div>

    {#if o.yearOpen}
      <section id="bridge-year" class="stack" aria-label={w('calendarTitle', { year })}>
        <div class="year-head">
          <span class="key">
            <span><i class="sw leave"></i>{w('keyLeave')}</span>
            <span><i class="sw hol"></i>{w('keyHoliday')}</span>
            {#if partials.length}<span><i class="sw part"></i>{w('keyPartial')}</span>{/if}
            <span><i class="sw off"></i>{w('keyOff')}</span>
          </span>
          <div class="weeks">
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
          </div>
        </div>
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
    {/if}

    {#if o.holsOpen}
      <section id="bridge-holidays" class="stack" aria-label={w('holidays', { n: counted.length })}>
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
    {/if}
  </div>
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

  /* On a computer the folds sit under the inputs, beside the list: tick there, see the year here. */
  @media (min-width: 760px) {
    .bridge {
      grid-template-rows: auto 1fr;
    }

    .plan {
      grid-column: 2;
      grid-row: 1 / span 2;
    }

    .folds {
      grid-column: 1;
      grid-row: 2;
      align-self: start;
    }
  }

  /* The week as one strip of seven, Monday first. */
  .days {
    justify-self: stretch;
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: 3px;
    max-width: 330px;
  }

  .day {
    min-width: 0;
    min-height: 40px;
    padding: 0;
    border: 1.5px solid var(--ink);
    font: 600 13px/1 var(--sans);
    color: var(--ink);
    background: var(--card);
  }

  .day[aria-pressed='true'] {
    background: var(--ink);
    color: var(--bg);
  }

  .between {
    display: grid;
    grid-template-columns: auto 1fr;
    align-items: center;
    gap: 8px 12px;
    margin: 8px 0 4px;
  }

  /* ── The plan: a line on top, then the breaks to tick ─────────────────────────────────── */

  .sum {
    margin: 0;
    font-size: 17px;
    font-weight: 600;
    line-height: 1.45;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .sum .hl {
    padding: 0 5px;
    font-weight: 800;
  }

  .rest {
    color: var(--ink-2);
    font-weight: 500;
    white-space: nowrap;
  }

  .rest.over {
    color: var(--bad);
  }

  .quiet {
    color: var(--ink-2);
    font-size: 15px;
    font-weight: 500;
  }

  .breaks {
    list-style: none;
    margin: 0;
    padding: 0 14px;
    border: 1.5px solid var(--ink);
    background: var(--card);
  }

  .breaks li {
    border-bottom: 1px dashed var(--rule);
  }

  .breaks li:last-child {
    border-bottom: 0;
  }

  .breaks label {
    display: grid;
    grid-template-columns: 20px minmax(0, 1fr);
    gap: 12px;
    align-items: start;
    padding: 10px 0;
    cursor: pointer;
  }

  .aside label {
    cursor: default;
  }

  /* The kit's check box, drawn for a real checkbox. */
  .tick {
    width: 20px;
    height: 20px;
    margin-top: 1px;
    border: 1.5px solid var(--ink);
    display: grid;
    place-items: center;
  }

  .tick :global(svg) {
    width: 14px;
    height: 14px;
    stroke-width: 2.6;
    opacity: 0;
  }

  .on .tick {
    background: var(--ink);
    color: var(--bg);
  }

  .on .tick :global(svg) {
    opacity: 1;
  }

  .aside .tick {
    border-style: dashed;
    border-color: var(--ink-2);
  }

  input:focus-visible + .tick {
    outline: 2px solid var(--ink);
    outline-offset: 2px;
  }

  .txt {
    display: grid;
    gap: 3px;
    min-width: 0;
  }

  .first {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 2px 10px;
    min-width: 0;
  }

  .first b {
    font-size: 15px;
    font-weight: 700;
    margin-right: auto;
  }

  /* Days off and the ratio stay together, at the right, on a line of their own if need be. */
  .fig {
    display: flex;
    align-items: baseline;
    gap: 10px;
    margin-left: auto;
  }

  .len {
    font: 500 13px/1.3 var(--mono);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .chip {
    font: 600 11px/1 var(--mono);
    font-variant-numeric: tabular-nums;
    padding: 3px 5px;
    border: 1px solid var(--ink);
    white-space: nowrap;
  }

  .txt small {
    color: var(--ink-2);
    font-size: 12px;
    line-height: 1.4;
    overflow-wrap: anywhere;
  }

  .aside .first,
  .aside .chip {
    color: var(--ink-2);
    border-color: var(--ink-2);
  }

  .acts {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  /* ── The folds: the year and the holidays, as the app's other openers ─────────────────── */

  .folds {
    display: grid;
    gap: 14px;
    min-width: 0;
    container-type: inline-size;
  }

  .openers {
    display: flex;
    flex-wrap: wrap;
    gap: 0 24px;
  }

  .opener {
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: 40px;
    color: var(--ink-2);
  }

  .opener :global(svg) {
    width: 16px;
    height: 16px;
    transition: transform 0.15s;
  }

  .opener[aria-expanded='true'] :global(svg) {
    transform: rotate(180deg);
  }

  .year-head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px 24px;
    padding-bottom: 8px;
    border-bottom: 1.5px solid var(--ink);
  }

  .key {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 12px;
    font-size: 13px;
    color: var(--ink-2);
    padding-top: 6px;
  }

  .key span {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }

  .weeks {
    display: grid;
    gap: 2px;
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

  @container (min-width: 560px) {
    .months {
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 22px 20px;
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

  .hols {
    list-style: none;
    margin: 0;
    padding: 0;
    max-width: 640px;
  }

  .hols li {
    display: grid;
    grid-template-columns: 8.5em minmax(0, 1fr);
    gap: 12px;
    align-items: baseline;
    padding: 9px 0;
    border-bottom: 1px dashed var(--rule);
  }

  .hols li:last-child {
    border-bottom: 0;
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
</style>
