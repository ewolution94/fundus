<!--
  F-802 Ruler: millimetres and centimetres, or inches (the shared Units setting), along the screen's
  long side. Until it's set it guesses from CSS's 96 px to the inch and says so; set once with a bank
  card held against the screen (drag or nudge the outline until it matches), the result is kept for
  this screen as an option. Two markers to drag, or move with the arrow keys; the distance between
  them is shown.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { Minus, Plus, Check as CheckIcon, X, CreditCard, RotateCcw } from '@lucide/svelte';
  import Seg from '../../components/kit/Seg.svelte';
  import SharedNote from '../../components/kit/SharedNote.svelte';
  import { words, t } from '../../lib/i18n.svelte.ts';
  import { remember } from '../../lib/memory.svelte.ts';
  import { formatNumber } from '../../lib/numbers.ts';
  import { shared, setShared } from '../../lib/settings.svelte.ts';
  import { CARD_W_MM, CARD_H_MM, CARD_R_MM, MM_PER_IN, GUESS_PX_PER_MM, screenKey, fromCard, clampPpm, ticks, sixteenths, stepMm, snapMm } from './ruler.ts';

  const w = words({
    en: {
      ruler: 'Ruler',
      markerA: 'First marker',
      markerB: 'Second marker',
      distance: 'Between the markers',
      units: 'Units',
      metric: 'Centimetres',
      imperial: 'Inches',
      nowMetric: 'Every tool now puts metric units first',
      nowImperial: 'Every tool now puts imperial units first',
      setting: 'Set with',
      calibrated: 'A bank card, on this screen: {ppm} px per mm',
      notCal: 'Not calibrated',
      guess: 'Not calibrated: a guess from 96 px to the inch, often wrong by a third.',
      calibrate: 'Calibrate with a card',
      again: 'Calibrate again',
      forget: 'Back to the guess',
      card: 'Card outline',
      cardSize: 'Card size',
      howTo: 'Hold a bank card (or any card that size: a driving licence, an ID card) flat against the screen, its corner in the outline’s corner. Drag the outline’s edge, or use − and +, until it matches the card’s edge.',
      smaller: 'Smaller',
      bigger: 'Bigger',
      done: 'Done',
      cancel: 'Cancel',
      drag: 'Drag a marker, or focus one and use the arrow keys (Shift for bigger steps).',
      mm: '{n} mm',
      cm: '{n} cm',
      in: '{n} in',
      about: 'about {n} in',
      perInch: 'That’s {n} px per inch on this screen.',
    },
    de: {
      ruler: 'Lineal',
      markerA: 'Erste Markierung',
      markerB: 'Zweite Markierung',
      distance: 'Zwischen den Markierungen',
      units: 'Einheiten',
      metric: 'Zentimeter',
      imperial: 'Zoll',
      nowMetric: 'Jedes Werkzeug nennt jetzt metrische Einheiten zuerst',
      nowImperial: 'Jedes Werkzeug nennt jetzt imperiale Einheiten zuerst',
      setting: 'Eingestellt mit',
      calibrated: 'Einer Bankkarte, auf diesem Bildschirm: {ppm} px pro mm',
      notCal: 'Nicht kalibriert',
      guess: 'Nicht kalibriert: geschätzt mit 96 px pro Zoll, oft um ein Drittel daneben.',
      calibrate: 'Mit einer Karte kalibrieren',
      again: 'Neu kalibrieren',
      forget: 'Zurück zur Schätzung',
      card: 'Umriss der Karte',
      cardSize: 'Kartengröße',
      howTo: 'Halt eine Bankkarte (oder eine andere Karte dieser Größe: Führerschein, Personalausweis) flach an den Bildschirm, ihre Ecke in die Ecke des Umrisses. Zieh am Rand des Umrisses oder nimm − und +, bis er zur Kante der Karte passt.',
      smaller: 'Kleiner',
      bigger: 'Größer',
      done: 'Fertig',
      cancel: 'Abbrechen',
      drag: 'Zieh eine Markierung, oder wähl eine aus und nimm die Pfeiltasten (mit Umschalt in größeren Schritten).',
      mm: '{n} mm',
      cm: '{n} cm',
      in: '{n} Zoll',
      about: 'etwa {n} Zoll',
      perInch: 'Das sind {n} px pro Zoll auf diesem Bildschirm.',
    },
  });

  // The calibration belongs to the screen, not to anything measured: one value per screen.
  const o = remember('ruler', { cal: {} as Record<string, number> });
  untrack(() => {
    const clean: Record<string, number> = {};
    for (const [k, v] of Object.entries(o.cal ?? {})) if (typeof v === 'number' && Number.isFinite(v)) clean[k] = clampPpm(v);
    o.cal = clean;
  });

  // ── The screen ─────────────────────────────────────────────────────────────────────────────

  const keyNow = () => screenKey(screen.width, screen.height, devicePixelRatio || 1);
  let key = $state(keyNow());
  let vertical = $state(innerHeight > innerWidth);

  $effect(() => {
    // Browser zoom and a turn of the phone both arrive as a resize.
    const onResize = () => {
      key = keyNow();
      vertical = innerHeight > innerWidth;
    };
    addEventListener('resize', onResize);
    return () => removeEventListener('resize', onResize);
  });

  const calibrated = $derived(key in o.cal);
  const ppm = $derived(o.cal[key] ?? GUESS_PX_PER_MM);
  const unit = $derived(shared.units);
  const mark = $derived(shared.decimal);

  // ── The ruler ──────────────────────────────────────────────────────────────────────────────

  let strip = $state<HTMLDivElement>();
  let length = $state(0);
  /** The scale starts this far in from the strip's ends, so a marker at zero (or at the end) shows
   *  its whole tab. Mirrored in the CSS as --pad. */
  const PAD = 16;

  $effect(() => {
    const el = strip;
    if (!el) return;
    const measure = () => (length = Math.max(0, (vertical ? el.clientHeight : el.clientWidth) - 2 * PAD));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  });

  const lengthMm = $derived(length / ppm);
  const marks = $derived(ticks(length, ppm, unit));
  const tickPath = $derived(
    marks
      .map((m) => {
        const l = [7, 11, 14, 18, 26][m.size];
        const a = Math.round(m.at) + 0.5;
        return vertical ? `M0 ${a}H${l}` : `M${a} 0V${l}`;
      })
      .join(''),
  );

  // The markers, in mm, so they stay put on the object when the ruler is set again.
  let a = $state(0);
  let b = $state(untrack(() => (shared.units === 'imperial' ? 2 * MM_PER_IN : 50)));
  const lo = $derived(Math.min(a, b));
  const hi = $derived(Math.max(a, b));
  const keep = (mm: number) => Math.min(Math.max(0, lengthMm), Math.max(0, mm));

  const span = $derived(Math.abs(b - a));
  const big = $derived(
    unit === 'metric'
      ? w('mm', { n: formatNumber(span, mark, { min: 1, max: 1 }) })
      : w('in', { n: formatNumber(span / MM_PER_IN, mark, { min: 2, max: 2 }) }),
  );
  const small = $derived(
    unit === 'metric'
      ? w('cm', { n: formatNumber(span / 10, mark, { min: 2, max: 2 }) })
      : w('about', { n: sixteenths(span / MM_PER_IN) }),
  );
  const valueText = (mm: number) => (unit === 'metric' ? w('mm', { n: formatNumber(mm, mark, { min: 1, max: 1 }) }) : w('in', { n: formatNumber(mm / MM_PER_IN, mark, { min: 2, max: 2 }) }));

  let drag: { id: number; which: 'a' | 'b' } | null = null;

  function along(e: PointerEvent): number {
    const r = strip!.getBoundingClientRect();
    return ((vertical ? e.clientY - r.top : e.clientX - r.left) - PAD || 0) / ppm;
  }

  function down(e: PointerEvent) {
    if (!strip || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const at = keep(along(e));
    const which = Math.abs(at - a) <= Math.abs(at - b) ? 'a' : 'b';
    drag = { id: e.pointerId, which };
    if (which === 'a') a = at;
    else b = at;
    try {
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
    } catch {}
    e.preventDefault();
  }

  function move(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.id) return;
    const at = keep(along(e));
    if (drag.which === 'a') a = at;
    else b = at;
  }

  function up(e: PointerEvent) {
    if (drag && e.pointerId === drag.id) drag = null;
  }

  /** The keys that move a thing along the ruler: towards its end, or back towards zero. */
  const forward = (k: string) => (vertical ? k === 'ArrowDown' || k === 'ArrowRight' : k === 'ArrowRight' || k === 'ArrowUp');
  const backward = (k: string) => (vertical ? k === 'ArrowUp' || k === 'ArrowLeft' : k === 'ArrowLeft' || k === 'ArrowDown');

  function nudge(e: KeyboardEvent, which: 'a' | 'b') {
    const now = which === 'a' ? a : b;
    const step = stepMm(unit, e.shiftKey);
    let next: number;
    if (forward(e.key)) next = now + step;
    else if (backward(e.key)) next = now - step;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') {
      // The last tick on the ruler.
      const fine = stepMm(unit, false);
      next = Math.floor(lengthMm / fine + 1e-9) * fine;
    }
    else return;
    e.preventDefault();
    const snapped = snapMm(next, unit, lengthMm);
    if (which === 'a') a = snapped;
    else b = snapped;
  }

  // Markers that the ruler got too short for (a turned phone) come back onto it.
  $effect(() => {
    const max = lengthMm;
    if (!(max > 0)) return;
    untrack(() => {
      if (a > max) a = max;
      if (b > max) b = max;
    });
  });

  // ── Calibrating ────────────────────────────────────────────────────────────────────────────

  let calibrating = $state(false);
  let draft = $state(GUESS_PX_PER_MM);
  let area = $state<HTMLDivElement>();
  let pull: number | null = null;

  function startCal() {
    draft = ppm;
    calibrating = true;
  }

  function done() {
    o.cal = { ...o.cal, [key]: clampPpm(draft) };
    calibrating = false;
  }

  function forget() {
    const next = { ...o.cal };
    delete next[key];
    o.cal = next;
  }

  /** The outline's long side, in px, as it's drawn now. */
  const longPx = $derived(draft * CARD_W_MM);
  const shortPx = $derived(draft * CARD_H_MM);
  const setLong = (px: number) => (draft = fromCard(px));

  function pullDown(e: PointerEvent) {
    if (!area || (e.pointerType === 'mouse' && e.button !== 0)) return;
    pull = e.pointerId;
    try {
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
    } catch {}
    pullMove(e);
    e.preventDefault();
  }

  function pullMove(e: PointerEvent) {
    if (pull !== e.pointerId || !area) return;
    const r = area.getBoundingClientRect();
    setLong(vertical ? e.clientY - r.top : e.clientX - r.left);
  }

  function pullKey(e: KeyboardEvent) {
    const step = e.shiftKey ? 5 : 0.5;
    if (forward(e.key)) setLong(longPx + step);
    else if (backward(e.key)) setLong(longPx - step);
    else if (e.key === 'Enter') done();
    // Esc leaves the calibration as it was, not the tool.
    else if (e.key === 'Escape') calibrating = false;
    else return;
    e.preventDefault();
  }
</script>

<div class="rul" class:v={vertical}>
  {#if calibrating}
    <div class="cal" bind:this={area} style:--long="{longPx}px" style:--short="{shortPx}px" style:--r="{CARD_R_MM * draft}px">
      <div class="card" aria-hidden="true">
        <span class="m size">{formatNumber(CARD_W_MM, mark, { min: 2, max: 2 })} × {formatNumber(CARD_H_MM, mark, { min: 2, max: 2 })} mm</span>
      </div>
      <!-- The outline's far edge: drag it, or use the arrow keys. -->
      <div
        class="pull"
        role="slider"
        tabindex="0"
        aria-label={w('card')}
        aria-orientation={vertical ? 'vertical' : 'horizontal'}
        aria-valuemin={Math.round(CARD_W_MM * 1.5)}
        aria-valuemax={Math.round(CARD_W_MM * 16)}
        aria-valuenow={Math.round(longPx)}
        aria-valuetext={`${formatNumber(draft, mark, { min: 2, max: 2 })} px/mm`}
        onpointerdown={pullDown}
        onpointermove={pullMove}
        onpointerup={() => (pull = null)}
        onpointercancel={() => (pull = null)}
        onkeydown={pullKey}
      ><i></i></div>
    </div>
  {:else}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="strip" bind:this={strip} onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up}>
      <svg class="scale" aria-hidden="true" width={vertical ? 92 : length} height={vertical ? length : 92}>
        <path class="tk" d={tickPath} />
        {#each marks as m (m.at)}
          {#if m.label !== undefined}
            {#if vertical}
              <text x="31" y={m.at} dominant-baseline="central">{m.label}</text>
            {:else}
              <text x={m.at} y="40" text-anchor={m.at > length - 8 ? 'end' : 'middle'}>{m.label}</text>
            {/if}
          {/if}
        {/each}
      </svg>
      <i class="span" style:--from="{lo * ppm}px" style:--to="{hi * ppm}px" aria-hidden="true"></i>
      {#each [['a', a], ['b', b]] as [which, mm] (which)}
        <div
          class="marker"
          role="slider"
          tabindex="0"
          style:--at="{(mm as number) * ppm}px"
          aria-label={which === 'a' ? w('markerA') : w('markerB')}
          aria-orientation={vertical ? 'vertical' : 'horizontal'}
          aria-valuemin={0}
          aria-valuemax={Math.round(lengthMm * 10) / 10}
          aria-valuenow={Math.round((mm as number) * 10) / 10}
          aria-valuetext={valueText(mm as number)}
          data-mm={Math.round((mm as number) * 10) / 10}
          onkeydown={(e) => nudge(e, which as 'a' | 'b')}
        ><i></i></div>
      {/each}
    </div>
  {/if}

  <div class="read">
    {#if calibrating}
      <p class="note">{w('howTo')}</p>
      <div class="acts">
        <button type="button" class="btn sq" aria-label={w('smaller')} title={w('smaller')} onclick={() => setLong(longPx - 0.5)}><Minus aria-hidden="true" /></button>
        <button type="button" class="btn sq" aria-label={w('bigger')} title={w('bigger')} onclick={() => setLong(longPx + 0.5)}><Plus aria-hidden="true" /></button>
        <b class="m ppm" data-draft={Math.round(draft * 1000) / 1000}>{formatNumber(draft, mark, { min: 2, max: 2 })} px/mm</b>
      </div>
      <div class="acts">
        <button type="button" class="btn ink" onclick={done}><CheckIcon aria-hidden="true" />{w('done')}</button>
        <button type="button" class="btn" onclick={() => (calibrating = false)}><X aria-hidden="true" />{w('cancel')}</button>
      </div>
    {:else}
      <span class="label">{w('distance')}</span>
      <div class="big"><b data-distance={Math.round(span * 10) / 10}>{big}</b></div>
      <span class="note">{small}</span>
      {#if !calibrated}<span class="flag m">{w('notCal')}</span>{/if}
    {/if}
  </div>
</div>

{#if !calibrating}
  <div class="cols">
    <div class="stack">
      <p class="note">{w('drag')}</p>
    </div>
    <div class="stack">
      <dl class="spec">
        <div>
          <dt>{w('units')}</dt>
          <dd>
            <Seg
              label={w('units')}
              value={unit}
              options={[
                { value: 'metric', label: w('metric') },
                { value: 'imperial', label: w('imperial') },
              ]}
              onchange={(v) => setShared('units', v, v === 'metric' ? w('nowMetric') : w('nowImperial'), t('tool.undo'))}
            />
            <SharedNote setting="units" />
          </dd>
        </div>
        <div>
          <dt>{w('setting')}</dt>
          <dd>
            {#if calibrated}
              <span>{w('calibrated', { ppm: formatNumber(ppm, mark, { min: 2, max: 2 }) })}</span>
              <span class="note">{w('perInch', { n: formatNumber(ppm * MM_PER_IN, mark, { max: 0 }) })}</span>
            {:else}
              <span class="note">{w('guess')}</span>
            {/if}
            <div class="acts">
              <button type="button" class="btn" onclick={startCal}><CreditCard aria-hidden="true" />{calibrated ? w('again') : w('calibrate')}</button>
              {#if calibrated}<button type="button" class="btn" onclick={forget}><RotateCcw aria-hidden="true" />{w('forget')}</button>{/if}
            </div>
          </dd>
        </div>
      </dl>
    </div>
  </div>
{/if}

<style>
  /* Laptop: the ruler across the top, the reading under it. Phone (portrait): the ruler down the
     left side, the reading beside it. */
  .rul {
    display: grid;
    gap: 14px;
    min-width: 0;
  }

  .rul.v {
    grid-template-columns: 92px minmax(0, 1fr);
    align-items: start;
    gap: 16px;
  }

  .strip {
    --pad: 16px;
    position: relative;
    height: 132px;
    border-top: 1.5px solid var(--ink);
    background: var(--card);
    overflow: clip;
    touch-action: none;
    cursor: ew-resize;
    user-select: none;
    -webkit-user-select: none;
  }

  .v .strip {
    height: min(calc(100dvh - 150px), 1000px);
    min-height: 320px;
    border-top: 0;
    border-left: 1.5px solid var(--ink);
    cursor: ns-resize;
  }

  .scale {
    position: absolute;
    inset: 0 auto auto var(--pad);
    overflow: visible;
  }

  .v .scale {
    inset: var(--pad) auto auto 0;
  }

  .tk {
    stroke: var(--ink);
    stroke-width: 1;
    fill: none;
    shape-rendering: crispEdges;
  }

  .scale text {
    font: 600 12px var(--mono);
    fill: var(--ink);
  }

  /* The span between the markers: the strip's one mark. */
  .span {
    position: absolute;
    top: 54px;
    left: calc(var(--pad) + var(--from));
    width: calc(var(--to) - var(--from));
    height: 8px;
    background: var(--mark);
    pointer-events: none;
  }

  .v .span {
    top: calc(var(--pad) + var(--from));
    left: 52px;
    width: 8px;
    height: calc(var(--to) - var(--from));
  }

  /* A marker: a hairline across the strip, a tab to hold below (beside) it. */
  .marker {
    position: absolute;
    top: 0;
    left: calc(var(--pad) + var(--at));
    width: 44px;
    height: 100%;
    margin-left: -22px;
    outline: none;
    touch-action: none;
  }

  .marker::before {
    content: '';
    position: absolute;
    top: 0;
    bottom: 40px;
    left: 21px;
    width: 2px;
    background: var(--ink);
  }

  .marker i {
    position: absolute;
    left: 10px;
    bottom: 6px;
    width: 24px;
    height: 30px;
    border: 1.5px solid var(--ink);
    background: var(--card);
    border-radius: 2px;
  }

  .marker:focus-visible i {
    outline: 2px solid var(--ink);
    outline-offset: 2px;
  }

  .v .marker {
    top: calc(var(--pad) + var(--at));
    left: 0;
    width: 100%;
    height: 44px;
    margin: -22px 0 0;
  }

  .v .marker::before {
    top: 21px;
    left: 0;
    right: 34px;
    bottom: auto;
    width: auto;
    height: 2px;
  }

  .v .marker i {
    left: auto;
    right: 2px;
    top: 10px;
    bottom: auto;
    width: 28px;
    height: 24px;
  }

  .read {
    display: grid;
    gap: 6px;
    align-content: start;
    justify-items: start;
    min-width: 0;
  }

  .read .big b {
    font-size: clamp(30px, 8vw, 44px);
  }

  .flag {
    margin-top: 4px;
    padding: 3px 6px;
    border: 1px solid var(--ink);
    text-transform: uppercase;
    font-size: 10px;
  }

  .acts {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }

  .acts .btn {
    min-height: 44px;
  }

  .sq {
    width: 44px;
    padding: 0;
  }

  .ppm {
    font-size: 13px;
    margin-left: 6px;
  }

  /* Calibrating: the card's outline from the corner, its far edge to pull. */
  .cal {
    position: relative;
    height: calc(var(--short) + 30px);
    min-width: 0;
    overflow: clip;
    touch-action: none;
  }

  .v .cal {
    grid-column: 1 / -1;
    height: min(calc(100dvh - 150px), 1000px);
    min-height: 320px;
  }

  .card {
    position: absolute;
    top: 0;
    left: 0;
    width: var(--long);
    height: var(--short);
    border: 2px solid var(--ink);
    border-radius: var(--r);
    background: var(--sunk);
    display: grid;
    place-items: center;
  }

  .v .card {
    width: var(--short);
    height: var(--long);
  }

  .card .size {
    color: var(--ink-2);
    font-size: 11px;
  }

  .pull {
    position: absolute;
    top: 0;
    left: var(--long);
    width: 44px;
    height: var(--short);
    margin-left: -22px;
    cursor: ew-resize;
    touch-action: none;
    outline: none;
  }

  .pull i {
    position: absolute;
    top: 50%;
    left: 10px;
    width: 24px;
    height: 56px;
    margin-top: -28px;
    background: var(--mark);
    border: 1.5px solid var(--ink);
    border-radius: 2px;
  }

  .pull:focus-visible i {
    outline: 2px solid var(--ink);
    outline-offset: 2px;
  }

  .v .pull {
    top: var(--long);
    left: 0;
    width: var(--short);
    height: 44px;
    margin: -22px 0 0;
    cursor: ns-resize;
  }

  .v .pull i {
    top: 10px;
    left: 50%;
    width: 56px;
    height: 24px;
    margin: 0 0 0 -28px;
  }

  .v .read {
    grid-column: 1 / -1;
  }

  .v .strip + .read {
    grid-column: 2;
  }
</style>
