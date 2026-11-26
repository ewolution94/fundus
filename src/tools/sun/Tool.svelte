<!--
  F-511 Sun & moon: a city (or typed coordinates with their zone) and a day, and back come the
  sun's times (rise, set, noon, day length, the three twilights, golden and blue hour), its height
  through the day as a curve, and the moon (its phase drawn, how much is lit, its age, rise and
  set, the next full and new moon). Times in the place's zone, the home zone's beside them when it
  differs. Everything is worked out here (sun.ts); the device's location is never asked for. The
  chosen city is kept; typed coordinates and the day are not.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import Receipt from '../../components/kit/Receipt.svelte';
  import Line from '../../components/kit/Line.svelte';
  import CopyButton from '../../components/kit/CopyButton.svelte';
  import DateIn from '../dates/DateIn.svelte';
  import { words, locale } from '../../lib/i18n.svelte.ts';
  import { remember } from '../../lib/memory.svelte.ts';
  import { shared } from '../../lib/settings.svelte.ts';
  import { texts, type Item } from '../../lib/inbox.svelte.ts';
  import type { Tool } from '../../lib/catalog.ts';
  import { todayIn, parseDate, toDays, fromDays } from '../dates/dates.ts';
  import { zonedToUtc, offsetAt, zoneCity, wall } from '../zones/zones.ts';
  import { sunDay, moonRise, phase, phaseName, nextPhases, curve, type Crossing, type Band, type PhaseName, DAY } from './sun.ts';
  import { PLACES, placeOf, findCities, nearest, parseCoords, type Place } from './places.ts';

  let { items }: { tool: Tool; items: Item[] } = $props();

  const w = words({
    en: {
      place: 'Place',
      search: 'A city, or coordinates',
      searchPlaceholder: 'Hamburg, Tokyo, or 52.52, 13.40',
      found: 'Places found',
      noMatch: 'No city called “{q}” in the list: type its coordinates instead.',
      useCoords: 'Use {coords}',
      coordsHint: 'Typed coordinates · zone guessed from {city}',
      noLocation: 'There’s no “my location” here: the browser would ask a network service where you are. Type the coordinates instead; they stay in this tab.',
      zone: 'Time zone',
      date: 'Day',
      today: 'Today',
      prev: 'Day before',
      next: 'Day after',
      sun: 'Sun',
      rise: 'Sunrise',
      set: 'Sunset',
      noon: 'Solar noon',
      noonAt: '{time} · {deg} high',
      length: 'Daylight',
      hm: '{h} h {m} min',
      polarDay: 'The sun doesn’t set: midnight sun.',
      polarNight: 'The sun doesn’t rise: polar night.',
      light: 'Light',
      golden: 'Golden hour',
      blue: 'Blue hour',
      morning: 'morning',
      evening: 'evening',
      allDay: 'all day',
      none: '—',
      fromOn: 'from {a}',
      until: 'until {b}',
      twilight: 'Twilight',
      civil: 'Civil',
      nautical: 'Nautical',
      astronomical: 'Astronomical',
      dawnDusk: '{a} and {b}',
      noneDay: '— midnight sun',
      noneNight: '— polar night',
      above: 'never dark enough',
      below: 'the sun stays lower',
      moon: 'Moon',
      lit: '{p} lit',
      phase: 'Phase',
      exactly: 'Exactly at',
      litLabel: 'Lit',
      age: '{d} days old',
      moonrise: 'Moonrise',
      moonset: 'Moonset',
      noRise: 'none this day',
      upAll: 'up all day',
      downAll: 'down all day',
      nextFull: 'Next full moon',
      nextNew: 'Next new moon',
      curve: 'The sun’s height through the day',
      curveNote: 'Yellow: the golden hours; lined: the blue hours; below the line the sun is down. The dashed line is the moon.',
      yours: '{time} your time',
      nextDay: 'the next day',
      prevDay: 'the day before',
      copy: 'Copy the times',
      key: 'Times in {zone}; the sun’s position by NOAA’s formulas, the moon’s by Meeus. Within a minute or two, for a flat horizon.',
      'phase.new': 'New moon',
      'phase.waxingCrescent': 'Waxing crescent',
      'phase.firstQuarter': 'First quarter',
      'phase.waxingGibbous': 'Waxing gibbous',
      'phase.full': 'Full moon',
      'phase.waningGibbous': 'Waning gibbous',
      'phase.lastQuarter': 'Last quarter',
      'phase.waningCrescent': 'Waning crescent',
      n: 'N',
      s: 'S',
      e: 'E',
      wst: 'W',
    },
    de: {
      place: 'Ort',
      search: 'Eine Stadt oder Koordinaten',
      searchPlaceholder: 'Hamburg, Tokio oder 52,52 13,40',
      found: 'Gefundene Orte',
      noMatch: 'Keine Stadt namens „{q}“ in der Liste: tipp stattdessen ihre Koordinaten.',
      useCoords: '{coords} nehmen',
      coordsHint: 'Getippte Koordinaten · Zeitzone geschätzt nach {city}',
      noLocation: 'Einen „Mein Standort“ gibt es hier nicht: der Browser würde einen Netzdienst fragen, wo du bist. Tipp stattdessen die Koordinaten; sie bleiben in diesem Tab.',
      zone: 'Zeitzone',
      date: 'Tag',
      today: 'Heute',
      prev: 'Tag davor',
      next: 'Tag danach',
      sun: 'Sonne',
      rise: 'Sonnenaufgang',
      set: 'Sonnenuntergang',
      noon: 'Sonnenhöchststand',
      noonAt: '{time} · {deg} hoch',
      length: 'Tageslicht',
      hm: '{h} Std. {m} Min.',
      polarDay: 'Die Sonne geht nicht unter: Mitternachtssonne.',
      polarNight: 'Die Sonne geht nicht auf: Polarnacht.',
      light: 'Licht',
      golden: 'Goldene Stunde',
      blue: 'Blaue Stunde',
      morning: 'morgens',
      evening: 'abends',
      allDay: 'den ganzen Tag',
      none: '—',
      fromOn: 'ab {a}',
      until: 'bis {b}',
      twilight: 'Dämmerung',
      civil: 'Bürgerliche',
      nautical: 'Nautische',
      astronomical: 'Astronomische',
      dawnDusk: '{a} und {b}',
      noneDay: '— Mitternachtssonne',
      noneNight: '— Polarnacht',
      above: 'wird nie dunkel genug',
      below: 'die Sonne bleibt tiefer',
      moon: 'Mond',
      lit: '{p} beleuchtet',
      phase: 'Phase',
      exactly: 'Genau um',
      litLabel: 'Beleuchtet',
      age: '{d} Tage alt',
      moonrise: 'Mondaufgang',
      moonset: 'Monduntergang',
      noRise: 'keiner an diesem Tag',
      upAll: 'den ganzen Tag am Himmel',
      downAll: 'den ganzen Tag unter dem Horizont',
      nextFull: 'Nächster Vollmond',
      nextNew: 'Nächster Neumond',
      curve: 'Die Höhe der Sonne über den Tag',
      curveNote: 'Gelb: die goldenen Stunden; gestreift: die blauen; unter der Linie ist die Sonne untergegangen. Gestrichelt: der Mond.',
      yours: '{time} bei dir',
      nextDay: 'am Tag darauf',
      prevDay: 'am Tag davor',
      copy: 'Zeiten kopieren',
      key: 'Zeiten in {zone}; die Sonne nach den Formeln der NOAA, der Mond nach Meeus. Auf ein, zwei Minuten genau, für einen flachen Horizont.',
      'phase.new': 'Neumond',
      'phase.waxingCrescent': 'Zunehmende Sichel',
      'phase.firstQuarter': 'Erstes Viertel',
      'phase.waxingGibbous': 'Zunehmender Mond',
      'phase.full': 'Vollmond',
      'phase.waningGibbous': 'Abnehmender Mond',
      'phase.lastQuarter': 'Letztes Viertel',
      'phase.waningCrescent': 'Abnehmende Sichel',
      n: 'N',
      s: 'S',
      e: 'O',
      wst: 'W',
    },
  });

  // The city is kept; typed coordinates (someone's home, maybe) never are.
  const home = shared.homeZone;
  const fallback = PLACES.find((p) => p.zone === home && p.name.en === zoneCity(home)) ?? PLACES.find((p) => p.zone === home) ?? placeOf('berlin')!;
  const o = remember('sun', { place: fallback.id });
  let typed = $state<Place | null>(null);
  const place = $derived(typed ?? placeOf(o.place) ?? fallback);

  let query = $state('');
  const coords = $derived(parseCoords(query));
  const found = $derived(coords ? [] : findCities(query));

  const lang = $derived(locale());
  const intl = $derived(lang === 'de' ? 'de-DE' : navigator.language?.toLowerCase().startsWith('en') ? navigator.language : 'en-GB');
  const twelve = $derived(/h1[12]/.test(new Intl.DateTimeFormat(intl, { hour: 'numeric' }).resolvedOptions().hourCycle ?? ''));
  const countryName = $derived.by(() => {
    try {
      const names = new Intl.DisplayNames([lang], { type: 'region' });
      return (code: string) => (code ? (names.of(code) ?? code) : '');
    } catch {
      return (code: string) => code;
    }
  });
  const allZones = (() => {
    try {
      const list = (Intl as unknown as { supportedValuesOf(k: string): string[] }).supportedValuesOf('timeZone');
      return list.includes('UTC') ? list : ['UTC', ...list];
    } catch {
      return ['UTC'];
    }
  })();

  let date = $state(untrack(() => todayIn(place.zone)));
  const today = $derived(todayIn(place.zone));
  const shift = (n: number) => (date = fromDays(toDays(date) + n));

  function choose(p: Place) {
    typed = null;
    o.place = p.id;
    query = '';
  }

  function useCoords() {
    if (!coords) return;
    const city = nearest(coords.lat, coords.lon);
    typed = { id: 'here', name: { en: deg(coords.lat, coords.lon), de: deg(coords.lat, coords.lon) }, country: '', lat: coords.lat, lon: coords.lon, zone: city.zone };
    guessedFrom = city;
    query = '';
  }
  let guessedFrom = $state<Place | null>(null);

  function keys(e: KeyboardEvent) {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (coords) useCoords();
      else if (found.length) choose(found[0]);
    } else if (e.key === 'Escape') query = '';
  }

  // ── The day ──
  const valid = $derived(/^\d{4}-\d{2}-\d{2}$/.test(date) && Number(date.slice(0, 4)) >= 1 && Number(date.slice(0, 4)) <= 9999);
  const span = $derived.by(() => {
    if (!valid) return null;
    const start = zonedToUtc(date, 0, 0, place.zone);
    const end = zonedToUtc(fromDays(toDays(date) + 1), 0, 0, place.zone);
    return { start, end, mid: zonedToUtc(date, 12, 0, place.zone) };
  });
  const s = $derived(span ? sunDay(span.mid, place.lat, place.lon) : null);
  const mr = $derived(span ? moonRise(span.start, span.end, place.lat, place.lon) : null);
  // The moon now when it's today there, else at midday.
  let now = $state(Date.now());
  $effect(() => {
    const timer = setInterval(() => (now = Date.now()), 60_000);
    return () => clearInterval(timer);
  });
  const moonT = $derived(span ? (date === today ? now : span.mid) : 0);
  const ph = $derived(span ? phase(moonT) : null);
  const phName = $derived(span && ph ? phaseName(span.start, span.end, ph) : null);
  const coming = $derived(span ? nextPhases(span.start) : []);
  const points = $derived(span ? curve(span.start, span.end, place.lat, place.lon) : []);

  // ── Words for times ──
  const time = (t: number) => new Intl.DateTimeFormat(intl, { hour: twelve ? 'numeric' : '2-digit', minute: '2-digit', timeZone: place.zone }).format(Math.round(t / 60_000) * 60_000);
  const homeTime = (t: number) => new Intl.DateTimeFormat(intl, { hour: twelve ? 'numeric' : '2-digit', minute: '2-digit', timeZone: home }).format(Math.round(t / 60_000) * 60_000);
  const otherZone = $derived(span ? offsetAt(home, span.mid) !== offsetAt(place.zone, span.mid) : false);
  const dayOf = (t: number) => {
    const wl = wall(place.zone, t);
    const iso = `${String(wl.y).padStart(4, '0')}-${String(wl.m).padStart(2, '0')}-${String(wl.d).padStart(2, '0')}`;
    return iso === date ? '' : iso > date ? ` (${w('nextDay')})` : ` (${w('prevDay')})`;
  };
  const at = (t: number) => `${time(t)}${dayOf(t)}`;
  const withHome = (t: number) => (otherZone ? `${at(t)} · ${w('yours', { time: homeTime(t) })}` : at(t));
  const riseSet = (c: Crossing) => (typeof c === 'number' ? withHome(c) : c === 'above' ? w('noneDay') : w('noneNight'));
  const band = (b: Band | null) => {
    if (!b) return w('none');
    if (b.from === null && b.to === null) return w('allDay');
    if (b.from === null) return w('until', { b: at(b.to!) });
    if (b.to === null) return w('fromOn', { a: at(b.from) });
    return `${at(b.from)} – ${at(b.to)}`;
  };
  const twilight = (a: Crossing, b: Crossing) => (typeof a === 'number' && typeof b === 'number' ? w('dawnDusk', { a: at(a), b: at(b) }) : typeof a === 'number' ? at(a) : a === 'above' ? w('above') : w('below'));
  const hm = (ms: number) => {
    const m = Math.round(ms / 60_000);
    return w('hm', { h: Math.floor(m / 60), m: m % 60 });
  };
  const num = (x: number, d = 0) => new Intl.NumberFormat(lang, { minimumFractionDigits: d, maximumFractionDigits: d }).format(x);
  const degree = (x: number) => `${num(x, 1)}°`;
  function deg(lat: number, lon: number) {
    return `${num(Math.abs(lat), 2)}° ${lat < 0 ? w('s') : w('n')}, ${num(Math.abs(lon), 2)}° ${lon < 0 ? w('wst') : w('e')}`;
  }
  const longDay = (t: number) => new Intl.DateTimeFormat(intl, { weekday: 'short', day: 'numeric', month: 'short', timeZone: place.zone }).format(t);
  const shortDay = (t: number) => new Intl.DateTimeFormat(intl, { day: 'numeric', month: 'short', timeZone: place.zone }).format(t);
  const phaseWord = (n: PhaseName) => w(`phase.${n}` as 'phase.new');

  const summary = $derived.by(() => {
    if (!s || !ph || !mr || !phName) return '';
    const lines = [`${place.name[lang]} · ${longDay(span!.mid)} · ${place.zone}`];
    if (s.polar === 'day') lines.push(w('polarDay'));
    else if (s.polar === 'night') lines.push(w('polarNight'));
    lines.push(`${w('rise')}: ${typeof s.rise === 'number' ? at(s.rise) : w('none')}`);
    lines.push(`${w('set')}: ${typeof s.set === 'number' ? at(s.set) : w('none')}`);
    lines.push(`${w('noon')}: ${w('noonAt', { time: at(s.noon), deg: degree(s.high) })}`);
    lines.push(`${w('length')}: ${hm(s.length)}`);
    lines.push(`${w('golden')}: ${band(s.golden.morning)}; ${band(s.golden.evening)}`);
    lines.push(`${w('blue')}: ${band(s.blue.morning)}; ${band(s.blue.evening)}`);
    lines.push(`${w('moon')}: ${phaseWord(phName.name)}, ${w('lit', { p: `${num(ph.lit * 100)} %` })}`);
    return lines.join('\n');
  });

  // ── The curve ──
  // Drawn at the width it's shown, so its words stay 11 px on a phone and on a laptop.
  let box = $state(640);
  const W = $derived(Math.max(300, Math.round(box)));
  const H = 220;
  const PAD = { l: 34, r: 8, t: 10, b: 26 };
  const range = $derived.by(() => {
    if (!points.length) return { lo: -20, hi: 60 };
    const hi = Math.min(90, Math.max(10, Math.ceil((Math.max(...points.map((p) => p.sun)) + 4) / 10) * 10));
    const lo = Math.max(-90, Math.min(-20, Math.floor((Math.min(...points.map((p) => p.sun)) - 2) / 10) * 10));
    return { lo, hi };
  });
  const x = (t: number) => (span ? PAD.l + ((t - span.start) / (span.end - span.start)) * (W - PAD.l - PAD.r) : 0);
  const y = (h: number) => PAD.t + ((range.hi - h) / (range.hi - range.lo)) * (H - PAD.t - PAD.b);
  const path = (key: 'sun' | 'moon') => points.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p[key]).toFixed(1)}`).join('');
  const spanOf = (b: Band | null, side: 'm' | 'e') => {
    if (!b || !span || !s) return null;
    const a = b.from ?? (side === 'm' ? span.start : s.noon);
    const z = b.to ?? (side === 'm' ? s.noon : span.end);
    const x1 = x(Math.max(span.start, a));
    const x2 = x(Math.min(span.end, z));
    return x2 > x1 ? { x: x1, w: x2 - x1 } : null;
  };
  const goldens = $derived(s ? [spanOf(s.golden.morning, 'm'), spanOf(s.golden.evening, 'e')].filter((v) => v !== null) : []);
  const blues = $derived(s ? [spanOf(s.blue.morning, 'm'), spanOf(s.blue.evening, 'e')].filter((v) => v !== null) : []);
  const ticks = $derived.by(() => {
    if (!span) return [];
    const out: { x: number; label: string }[] = [];
    for (let h = 0; h <= 24; h += 3) {
      const t = zonedToUtc(h === 24 ? fromDays(toDays(date) + 1) : date, h === 24 ? 0 : h, 0, place.zone);
      out.push({ x: x(t), label: String(h % 24).padStart(2, '0') });
    }
    return out;
  });
  const levels = $derived([range.hi, ...(range.hi > 40 ? [30] : []), 0, range.lo].filter((v, i, a) => a.indexOf(v) === i));

  // ── The moon drawn: the lit part on the right while it waxes (north of the equator). ──
  const R = 40;
  const litPath = $derived.by(() => {
    if (!ph) return '';
    const k = Math.max(0, Math.min(1, ph.lit));
    const sx = 1 - 2 * k;
    const rx = Math.abs(sx) * R;
    return `M0 ${-R}A${R} ${R} 0 0 1 0 ${R}A${rx.toFixed(2)} ${R} 0 0 ${sx > 0 ? 0 : 1} 0 ${-R}Z`;
  });
  const mirror = $derived(ph ? (ph.waxing ? 1 : -1) * (place.lat < 0 ? -1 : 1) : 1);

  // A day pasted or dropped on the home: it opens. Last, as the learnings ask.
  const given = untrack(() => texts(items))[0];
  if (given) {
    const d = parseDate(given);
    if (d) date = d;
  }
</script>

<div class="cols">
  <dl class="spec">
    <div>
      <dt>{w('place')}</dt>
      <dd class="finder">
        <b class="here">{place.name[lang]}</b>
        <span class="note">
          {place.country ? `${countryName(place.country)} · ` : ''}{deg(place.lat, place.lon)}
          {#if typed && guessedFrom}<br />{w('coordsHint', { city: guessedFrom.name[lang] })}{/if}
        </span>
        <input
          id="sun-place"
          class="field"
          type="text"
          enterkeyhint="search"
          autocomplete="off"
          spellcheck="false"
          aria-label={w('search')}
          placeholder={w('searchPlaceholder')}
          value={query}
          oninput={(e) => (query = e.currentTarget.value)}
          onkeydown={keys}
        />
        {#if query.trim()}
          {#if coords}
            <ul class="found" aria-label={w('found')}>
              <li>
                <button type="button" onclick={useCoords}>
                  <b>{w('useCoords', { coords: deg(coords.lat, coords.lon) })}</b>
                  <small>{w('coordsHint', { city: nearest(coords.lat, coords.lon).name[lang] })}</small>
                </button>
              </li>
            </ul>
          {:else if found.length}
            <ul class="found" aria-label={w('found')}>
              {#each found as p (p.id)}
                <li>
                  <button type="button" onclick={() => choose(p)}>
                    <b>{p.name[lang]}</b>
                    <small>{countryName(p.country)} · {deg(p.lat, p.lon)}</small>
                  </button>
                </li>
              {/each}
            </ul>
          {:else}
            <span class="note">{w('noMatch', { q: query.trim() })}</span>
          {/if}
        {/if}
        <span class="note">{w('noLocation')}</span>
      </dd>
    </div>
    {#if typed}
      <div>
        <dt><label for="sun-zone">{w('zone')}</label></dt>
        <dd>
          <select id="sun-zone" class="field" value={typed.zone} onchange={(e) => typed && (typed = { ...typed, zone: e.currentTarget.value })}>
            {#each allZones.includes(typed.zone) ? allZones : [typed.zone, ...allZones] as z (z)}<option value={z}>{z.replace(/_/g, ' ')}</option>{/each}
          </select>
        </dd>
      </div>
    {/if}
    <div>
      <dt>{w('date')}</dt>
      <dd>
        <DateIn value={date} label={w('date')} today={today} todayLabel={w('today')} oninput={(v) => (date = v)} />
        {#if valid}
          <div class="steps">
            <button type="button" class="btn small" onclick={() => shift(-1)} aria-label={w('prev')}>‹ {w('prev')}</button>
            <button type="button" class="btn small" onclick={() => shift(1)} aria-label={w('next')}>{w('next')} ›</button>
          </div>
        {/if}
      </dd>
    </div>
  </dl>

  <div class="stack">
    {#if s && span}
      {#if s.polar}<p class="note polar" role="status">{s.polar === 'day' ? w('polarDay') : w('polarNight')}</p>{/if}
      <Receipt title={w('sun')} aside={longDay(span.mid)}>
        <Line label={w('rise')} value={riseSet(s.rise)} copy={null} total />
        <Line label={w('set')} value={riseSet(s.set)} copy={null} total />
        <Line label={w('noon')} value={w('noonAt', { time: at(s.noon), deg: degree(s.high) })} copy={null} />
        <Line label={w('length')} value={hm(s.length)} copy={null} />
      </Receipt>
      <Receipt title={w('light')} aside={place.zone.replace(/_/g, ' ')}>
        <Line label={`${w('golden')}, ${w('morning')}`} value={band(s.golden.morning)} copy={null} />
        <Line label={`${w('golden')}, ${w('evening')}`} value={band(s.golden.evening)} copy={null} />
        <Line label={`${w('blue')}, ${w('morning')}`} value={band(s.blue.morning)} copy={null} />
        <Line label={`${w('blue')}, ${w('evening')}`} value={band(s.blue.evening)} copy={null} />
        <Line label={`${w('twilight')}: ${w('civil')}`} value={twilight(s.dawn.civil, s.dusk.civil)} copy={null} />
        <Line label={`${w('twilight')}: ${w('nautical')}`} value={twilight(s.dawn.nautical, s.dusk.nautical)} copy={null} />
        <Line label={`${w('twilight')}: ${w('astronomical')}`} value={twilight(s.dawn.astronomical, s.dusk.astronomical)} copy={null} />
      </Receipt>
      <div class="acts"><CopyButton text={summary} variant="button" label={w('copy')} /></div>
    {/if}
  </div>

  {#if s && span && ph && mr && phName}
    <section class="wide stack" aria-label={w('curve')}>
      <h2 class="h">{w('curve')}</h2>
      <div class="curvebox" bind:clientWidth={box}>
        <svg class="curve" viewBox="0 0 {W} {H}" style:height="{H}px" preserveAspectRatio="none" role="img" aria-label={w('curve')} data-out="curve">
          <defs>
            <clipPath id="sun-plot"><rect x={PAD.l} y={PAD.t} width={W - PAD.l - PAD.r} height={H - PAD.t - PAD.b} /></clipPath>
            <pattern id="sun-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="6" class="hatch" />
            </pattern>
          </defs>
          <rect x={PAD.l} y={y(0)} width={W - PAD.l - PAD.r} height={Math.max(0, H - PAD.b - y(0))} class="below" />
          {#each blues as b, i (i)}<rect x={b.x} y={PAD.t} width={b.w} height={H - PAD.t - PAD.b} fill="url(#sun-hatch)" class="blue" />{/each}
          {#each goldens as g, i (i)}<rect x={g.x} y={PAD.t} width={g.w} height={H - PAD.t - PAD.b} class="gold" />{/each}
          {#each levels as l (l)}
            <line x1={PAD.l} x2={W - PAD.r} y1={y(l)} y2={y(l)} class={l === 0 ? 'horizon' : 'grid'} />
            <text x={PAD.l - 6} y={y(l) + 4} class="lab" text-anchor="end">{l}°</text>
          {/each}
          {#each ticks as tk, i (i)}
            <line x1={tk.x} x2={tk.x} y1={H - PAD.b} y2={H - PAD.b + 4} class="tick" />
            <text x={tk.x} y={H - 8} class="lab" text-anchor={i === 0 ? 'start' : i === ticks.length - 1 ? 'end' : 'middle'}>{tk.label}</text>
          {/each}
          <g clip-path="url(#sun-plot)">
            <path d={path('moon')} class="moonline" />
            <path d={path('sun')} class="sunline" />
          </g>
          {#if typeof s.rise === 'number' && s.rise >= span.start && s.rise <= span.end}<circle cx={x(s.rise)} cy={y(-0.833)} r="3.5" class="dot" />{/if}
          {#if typeof s.set === 'number' && s.set >= span.start && s.set <= span.end}<circle cx={x(s.set)} cy={y(-0.833)} r="3.5" class="dot" />{/if}
          {#if s.noon >= span.start && s.noon <= span.end}<circle cx={x(s.noon)} cy={y(s.high)} r="4" class="dot" />{/if}
          {#if date === today && now >= span.start && now <= span.end}<line x1={x(now)} x2={x(now)} y1={PAD.t} y2={H - PAD.b} class="now" />{/if}
        </svg>
      </div>
      <p class="note">{w('curveNote')}</p>
    </section>

    <section class="wide moonbox" aria-label={w('moon')}>
      <svg class="disc" viewBox="-48 -48 96 96" role="img" aria-label={`${phaseWord(phName.name)}, ${w('lit', { p: `${num(ph.lit * 100)} %` })}`} data-out="moon">
        <circle r={R} class="dark" />
        <path d={litPath} class="litpart" transform="scale({mirror} 1)" />
        <circle r={R} class="rim" />
      </svg>
      <Receipt title={w('moon')} aside={phaseWord(phName.name)}>
        <Line label={w('phase')} value={phaseWord(phName.name)} copy={null} />
        {#if phName.at !== null}<Line label={w('exactly')} value={withHome(phName.at)} copy={null} />{/if}
        <Line label={w('litLabel')} value={`${num(ph.lit * 100)} % · ${w('age', { d: num(ph.age, 1) })}`} copy={null} />
        <Line label={w('moonrise')} value={mr.rise !== null ? withHome(mr.rise) : mr.always === 'up' ? w('upAll') : mr.always === 'down' ? w('downAll') : w('noRise')} copy={null} />
        <Line label={w('moonset')} value={mr.set !== null ? withHome(mr.set) : mr.always === 'up' ? w('upAll') : mr.always === 'down' ? w('downAll') : w('noRise')} copy={null} />
        {#each coming.filter((c) => c.name === 'full' || c.name === 'new') as c (c.name)}
          <Line label={c.name === 'full' ? w('nextFull') : w('nextNew')} value={`${shortDay(c.at)}, ${time(c.at)}`} copy={null} />
        {/each}
      </Receipt>
    </section>

    <p class="wide note">{w('key', { zone: place.zone.replace(/_/g, ' ') })}</p>
  {/if}
</div>

<style>
  .finder {
    display: grid;
    gap: 8px;
  }

  .here {
    font-size: 22px;
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1.1;
  }

  .finder .field {
    max-width: 360px;
  }

  .found {
    list-style: none;
    margin: 0;
    padding: 0;
    width: 100%;
    max-width: 360px;
    border: 1.5px solid var(--ink);
    background: var(--card);
  }

  .found li + li {
    border-top: 1px solid var(--rule);
  }

  .found button {
    display: grid;
    width: 100%;
    min-height: 44px;
    padding: 6px 10px;
    text-align: left;
  }

  .found b {
    font-size: 15px;
    font-weight: 600;
  }

  .found small {
    font-size: 12px;
    color: var(--ink-2);
  }

  @media (hover: hover) and (pointer: fine) {
    .found button:hover {
      background: var(--sunk);
    }
  }

  .steps {
    display: flex;
    gap: 8px;
    margin-top: 10px;
    flex-wrap: wrap;
  }

  .acts {
    display: flex;
    gap: 8px;
  }

  .polar {
    font-weight: 600;
    color: var(--ink);
  }

  .curvebox {
    min-width: 0;
  }

  .curve {
    width: 100%;
    display: block;
    border: 1.5px solid var(--ink);
    background: var(--card);
  }

  .curve .below {
    fill: var(--sunk);
  }

  .curve .gold {
    fill: var(--mark);
    opacity: 0.75;
  }

  .curve .hatch {
    stroke: var(--ink-2);
    stroke-width: 1.2;
  }

  .curve .grid {
    stroke: var(--rule);
    stroke-width: 1;
    stroke-dasharray: 2 3;
  }

  .curve .horizon {
    stroke: var(--ink);
    stroke-width: 1;
  }

  .curve .tick {
    stroke: var(--ink-2);
  }

  .curve .lab {
    font: 500 11px var(--mono);
    fill: var(--ink-2);
  }

  .curve .sunline {
    fill: none;
    stroke: var(--ink);
    stroke-width: 2.25;
    stroke-linejoin: round;
  }

  .curve .moonline {
    fill: none;
    stroke: var(--ink-2);
    stroke-width: 1.5;
    stroke-dasharray: 5 4;
  }

  .curve .dot {
    fill: var(--card);
    stroke: var(--ink);
    stroke-width: 2;
  }

  .curve .now {
    stroke: var(--ink);
    stroke-width: 1;
    stroke-dasharray: 1 3;
  }

  .moonbox {
    display: grid;
    gap: 20px;
    align-items: start;
  }

  @media (min-width: 760px) {
    .moonbox {
      grid-template-columns: 150px 1fr;
    }
  }

  .disc {
    width: 120px;
    height: 120px;
    justify-self: center;
  }

  .disc .dark {
    fill: var(--sunk);
  }

  /* The moon region's one yellow: its lit part. */
  .disc .litpart {
    fill: var(--mark);
  }

  .disc .rim {
    fill: none;
    stroke: var(--ink);
    stroke-width: 1.5;
  }
</style>
