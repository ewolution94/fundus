<!--
  F-801 Test a used device: a checklist for a phone or a laptop bought second hand. Each check opens
  in turn (the screen's colour fields, a touch grid, the keyboard, the speakers, the microphone, the
  cameras, vibration, the motion sensors), and is marked OK, Problem (with a note) or Skip. The
  summary, with the device's facts at the top, copies as text. Every stream a check opens stops when
  it closes; nothing is kept, the checklist goes with the page.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import { ChevronDown, Check as CheckIcon, TriangleAlert, SkipForward, ArrowRight } from '@lucide/svelte';
  import CopyButton from '../../components/kit/CopyButton.svelte';
  import { words, locale } from '../../lib/i18n.svelte.ts';
  import { formatNumber } from '../../lib/numbers.ts';
  import { shared } from '../../lib/settings.svelte.ts';
  import Screen from './Screen.svelte';
  import Touch from './Touch.svelte';
  import Keys from './Keys.svelte';
  import Speakers from './Speakers.svelte';
  import Mic from './Mic.svelte';
  import Cameras from './Cameras.svelte';
  import Vibration from './Vibration.svelte';
  import Motion from './Motion.svelte';
  import { mark } from '../../lib/leave.svelte.ts';
  import { still } from '../../lib/motion.svelte.ts';
  import { CHECKS, nextOpen, summary, ratioText, type CheckId, type Status } from './devicetest.ts';

  const w = words({
    en: {
      checks: 'The checks',
      progress: '{n} of {total} done',
      screen: 'Screen',
      screenDesc: 'Dead and stuck pixels, blotches, banding',
      touch: 'Touch',
      touchDesc: 'Dead spots, and how many fingers at once',
      keys: 'Keys',
      keysDesc: 'Every key of the keyboard',
      speakers: 'Speakers',
      speakersDesc: 'Left, right, and rattles in the bass',
      mic: 'Microphone',
      micDesc: 'Five seconds recorded and played back',
      cameras: 'Cameras',
      camerasDesc: 'Each camera’s picture and size',
      vibration: 'Vibration',
      vibrationDesc: 'A buzz you can feel',
      motion: 'Motion sensors',
      motionDesc: 'Tilt and movement readings',
      todo: 'Not tested',
      ok: 'OK',
      problem: 'Problem',
      skip: 'Skipped',
      skipIt: 'Skip',
      verdict: 'How did it do',
      whatsWrong: 'What’s wrong',
      wrongHolder: 'For the summary, e.g. a dead pixel top left',
      next: 'Next check',
      device: 'This device',
      screenFact: 'Screen',
      screenValue: '{w} × {h} px, {dw} × {dh} device pixels',
      window: 'Window',
      ratio: 'Pixel ratio',
      touches: 'Touch points',
      noTouch: 'none (no touch screen)',
      colours: 'Colours',
      hdr: 'HDR',
      cores: 'Processor threads',
      memory: 'Memory',
      atLeast: 'at least {n} GB',
      summary: 'Summary',
      title: 'Used device test, {date}',
      copy: 'Copy the checklist',
      kept: 'Nothing is kept: the checklist goes when you leave the page. Copy it to keep it.',
      allDone: 'Every check is marked.',
    },
    de: {
      checks: 'Die Tests',
      progress: '{n} von {total} fertig',
      screen: 'Bildschirm',
      screenDesc: 'Tote und hängende Pixel, Flecken, Banding',
      touch: 'Touch',
      touchDesc: 'Tote Stellen, und wie viele Finger auf einmal',
      keys: 'Tasten',
      keysDesc: 'Jede Taste der Tastatur',
      speakers: 'Lautsprecher',
      speakersDesc: 'Links, rechts und Klappern im Bass',
      mic: 'Mikrofon',
      micDesc: 'Fünf Sekunden aufnehmen und anhören',
      cameras: 'Kameras',
      camerasDesc: 'Bild und Größe jeder Kamera',
      vibration: 'Vibration',
      vibrationDesc: 'Ein Summen, das man spürt',
      motion: 'Bewegungssensoren',
      motionDesc: 'Neigung und Bewegung',
      todo: 'Nicht getestet',
      ok: 'OK',
      problem: 'Problem',
      skip: 'Übersprungen',
      skipIt: 'Überspringen',
      verdict: 'Wie war es',
      whatsWrong: 'Was ist los',
      wrongHolder: 'Für die Zusammenfassung, z. B. toter Pixel oben links',
      next: 'Nächster Test',
      device: 'Dieses Gerät',
      screenFact: 'Bildschirm',
      screenValue: '{w} × {h} px, {dw} × {dh} Gerätepixel',
      window: 'Fenster',
      ratio: 'Pixeldichte',
      touches: 'Touch-Punkte',
      noTouch: 'keine (kein Touchscreen)',
      colours: 'Farben',
      hdr: 'HDR',
      cores: 'Prozessor-Threads',
      memory: 'Arbeitsspeicher',
      atLeast: 'mindestens {n} GB',
      summary: 'Zusammenfassung',
      title: 'Test eines gebrauchten Geräts, {date}',
      copy: 'Checkliste kopieren',
      kept: 'Nichts wird behalten: die Checkliste geht, wenn du die Seite verlässt. Kopier sie, um sie zu behalten.',
      allDone: 'Jeder Test ist markiert.',
    },
  });

  // ── The device's facts ─────────────────────────────────────────────────────────────────────

  const media = (q: string) => typeof matchMedia === 'function' && matchMedia(q).matches;
  let win = $state({ w: innerWidth, h: innerHeight });
  $effect(() => {
    const on = () => (win = { w: innerWidth, h: innerHeight });
    addEventListener('resize', on);
    return () => removeEventListener('resize', on);
  });

  const facts = $derived.by((): [string, string][] => {
    const r = devicePixelRatio || 1;
    const list: [string, string][] = [
      [w('screenFact'), w('screenValue', { w: screen.width, h: screen.height, dw: Math.round(screen.width * r), dh: Math.round(screen.height * r) })],
      [w('window'), `${win.w} × ${win.h} px`],
      [w('ratio'), ratioText(r, shared.decimal)],
      [w('touches'), navigator.maxTouchPoints ? String(navigator.maxTouchPoints) : w('noTouch')],
    ];
    const gamut = media('(color-gamut: rec2020)') ? 'Rec. 2020' : media('(color-gamut: p3)') ? 'Display P3' : 'sRGB';
    list.push([w('colours'), media('(dynamic-range: high)') ? `${gamut}, ${w('hdr')}` : gamut]);
    if (navigator.hardwareConcurrency) list.push([w('cores'), String(navigator.hardwareConcurrency)]);
    const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
    if (mem) list.push([w('memory'), w('atLeast', { n: formatNumber(mem, shared.decimal) })]);
    return list;
  });

  // ── The checklist ──────────────────────────────────────────────────────────────────────────

  const blank = <T,>(v: T) => Object.fromEntries(CHECKS.map((id) => [id, v])) as Record<CheckId, T>;
  let statuses = $state<Record<CheckId, Status>>(blank<Status>('todo'));
  let notes = $state<Record<CheckId, string>>(blank(''));
  let details = $state<Record<CheckId, string>>(blank(''));
  let open = $state<CheckId | null>('screen');

  const done = $derived(CHECKS.filter((id) => statuses[id] !== 'todo').length);

  async function toggle(id: CheckId) {
    open = open === id ? null : id;
    await tick();
    if (open) document.getElementById(`dt-row-${open}`)?.scrollIntoView({ block: 'nearest' });
  }

  async function verdict(id: CheckId, s: Status) {
    statuses[id] = s;
    // A checklist under way is work: nothing keeps it, so leaving asks first.
    mark();
    if (s === 'problem') {
      await tick();
      document.getElementById(`dt-note-${id}`)?.focus();
      return;
    }
    await goOn(id);
  }

  async function goOn(id: CheckId) {
    open = nextOpen(statuses, id);
    await tick();
    if (open) {
      const row = document.getElementById(`dt-row-${open}`);
      row?.scrollIntoView({ block: 'start', behavior: still() ? 'auto' : 'smooth' });
      row?.focus({ preventScroll: true });
    }
  }

  const result = (id: CheckId) => (detail: string) => (details[id] = detail);

  const dateText = $derived(new Intl.DateTimeFormat(locale() === 'de' ? 'de-DE' : 'en-GB', { dateStyle: 'long' }).format(new Date()));
  const text = $derived(
    summary(
      w('title', { date: dateText }),
      facts,
      CHECKS.map((id) => ({ name: w(id), status: w(statuses[id]), detail: details[id], note: statuses[id] === 'problem' ? notes[id] : '' })),
    ),
  );
</script>

<div class="cols">
  <div class="stack">
    <h2 class="h">{w('checks')}<em data-done={done}>{w('progress', { n: done, total: CHECKS.length })}</em></h2>
    <ol class="checks">
      {#each CHECKS as id, i (id)}
        {@const s = statuses[id]}
        <li class="check" class:open={open === id} data-check={id} data-status={s}>
          <h3>
            <button type="button" class="row" id="dt-row-{id}" aria-expanded={open === id} aria-controls="dt-body-{id}" onclick={() => toggle(id)}>
              <span class="no m">{String(i + 1).padStart(2, '0')}</span>
              <span class="what">
                <b>{w(id)}</b>
                <small>{w(`${id}Desc`)}</small>
              </span>
              <span class="st m">
                {#if s === 'ok'}<CheckIcon aria-hidden="true" />{:else if s === 'problem'}<TriangleAlert aria-hidden="true" />{/if}
                {w(s)}
              </span>
              <ChevronDown class="chev" aria-hidden="true" />
            </button>
          </h3>
          {#if open === id}
            <div class="body" id="dt-body-{id}">
              {#if id === 'screen'}
                <Screen />
              {:else if id === 'touch'}
                <Touch onresult={result(id)} />
              {:else if id === 'keys'}
                <Keys onresult={result(id)} />
              {:else if id === 'speakers'}
                <Speakers />
              {:else if id === 'mic'}
                <Mic onresult={result(id)} />
              {:else if id === 'cameras'}
                <Cameras onresult={result(id)} />
              {:else if id === 'vibration'}
                <Vibration />
              {:else}
                <Motion onresult={result(id)} />
              {/if}
              <div class="verdict" role="group" aria-label={w('verdict')}>
                <button type="button" class="btn" aria-pressed={s === 'ok'} onclick={() => verdict(id, 'ok')}><CheckIcon aria-hidden="true" />{w('ok')}</button>
                <button type="button" class="btn" aria-pressed={s === 'problem'} onclick={() => verdict(id, 'problem')}><TriangleAlert aria-hidden="true" />{w('problem')}</button>
                <button type="button" class="btn" aria-pressed={s === 'skip'} onclick={() => verdict(id, 'skip')}><SkipForward aria-hidden="true" />{w('skipIt')}</button>
              </div>
              {#if s === 'problem'}
                <label class="wrong">
                  <span class="label">{w('whatsWrong')}</span>
                  <input id="dt-note-{id}" class="field" type="text" autocomplete="off" placeholder={w('wrongHolder')} bind:value={notes[id]} onkeydown={(e) => {
                    if (e.key !== 'Enter') return;
                    // Else the Enter that's still down would press the next row, focused by now.
                    e.preventDefault();
                    goOn(id);
                  }} />
                </label>
                <button type="button" class="btn next" onclick={() => goOn(id)}>{w('next')}<ArrowRight aria-hidden="true" /></button>
              {/if}
            </div>
          {/if}
        </li>
      {/each}
    </ol>
    {#if done === CHECKS.length}<p class="note" role="status">{w('allDone')}</p>{/if}
  </div>

  <div class="stack">
    <h2 class="h">{w('device')}</h2>
    <dl class="spec facts">
      {#each facts as [label, value] (label)}
        <div><dt>{label}</dt><dd>{value}</dd></div>
      {/each}
    </dl>
    <h2 class="h">{w('summary')}</h2>
    <pre class="mono-out sum" data-summary>{text}</pre>
    <CopyButton {text} variant="button" label={w('copy')} />
    <p class="note">{w('kept')}</p>
  </div>
</div>

<style>
  .checks {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
  }

  .check {
    border-bottom: 1px solid var(--rule);
  }

  .check h3 {
    margin: 0;
    font: inherit;
  }

  .row {
    width: 100%;
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto 18px;
    align-items: center;
    gap: 12px;
    min-height: 56px;
    padding: 8px 0;
    text-align: left;
    color: var(--ink);
  }

  .no {
    padding: 3px 5px 2px;
    border: 1px solid var(--ink-2);
    color: var(--ink-2);
    font-size: 10px;
  }

  /* The open check: its number is marked. */
  .open .no {
    background: var(--mark);
    border-color: var(--mark);
    color: var(--mark-ink);
  }

  .what {
    display: grid;
    gap: 2px;
    min-width: 0;
  }

  .what b {
    font-size: 16px;
    font-weight: 700;
  }

  .what small {
    font-size: 13px;
    color: var(--ink-2);
  }

  .st {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 11px;
    text-transform: uppercase;
    color: var(--ink-2);
    white-space: nowrap;
  }

  .st :global(svg) {
    width: 14px;
    height: 14px;
  }

  [data-status='ok'] .st {
    color: var(--ok);
  }

  [data-status='problem'] .st {
    color: var(--bad);
  }

  .row :global(.chev) {
    width: 18px;
    height: 18px;
    color: var(--ink-2);
    transition: rotate 0.2s ease;
  }

  .open .row :global(.chev) {
    rotate: 180deg;
  }

  .body {
    display: grid;
    gap: 12px;
    justify-items: start;
    padding: 4px 0 18px;
    min-width: 0;
  }

  .body > :global(*) {
    max-width: 100%;
  }

  .body :global(.board),
  .body :global(.spec),
  .body :global(.cams),
  .body :global(.view),
  .body :global(.meter),
  .wrong {
    justify-self: stretch;
  }

  .verdict {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 6px;
    padding-top: 12px;
    border-top: 1px dashed var(--rule);
    justify-self: stretch;
  }

  .verdict .btn {
    min-height: 44px;
    flex: 1 1 0;
    min-width: 0;
  }

  .verdict .btn[aria-pressed='true'] {
    background: var(--ink);
    color: var(--bg);
  }

  .wrong {
    display: grid;
    gap: 6px;
  }

  .next {
    min-height: 44px;
  }

  .facts dd {
    overflow-wrap: anywhere;
  }

  .sum {
    margin: 0;
    padding: 12px;
    border: 1px solid var(--rule);
    background: var(--card);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    font-size: 12px;
    line-height: 1.55;
  }

  @media (prefers-reduced-motion: reduce) {
    .row :global(.chev) {
      transition: none;
    }
  }
</style>
