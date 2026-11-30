<!--
  F-307 Tap tempo: tap along to a song on one big pad and its tempo shows big, a whole number, with
  the decimal and how sure it is in small. The pad answers pointerdown, so the moment the finger lands
  counts, not the click after it; on a computer Space, Enter or any letter key taps too. The last eight
  gaps count, a missed or doubled tap left out (tuner/metronome.ts reads them, as the metronome's own
  Tap does); two seconds without a tap and the next one starts over. ½× and 2× fix a reading at half
  or double time; how steady the taps are; Copy; "Metronome at this tempo" hands the BPM to F-305.
  Nothing is kept: a tempo tapped is the moment's.
-->
<script lang="ts">
  import { Hand, RotateCcw, ArrowRight } from '@lucide/svelte';
  import CopyButton from '../../components/kit/CopyButton.svelte';
  import { words } from '../../lib/i18n.svelte.ts';
  import { shared } from '../../lib/settings.svelte.ts';
  import { formatNumber } from '../../lib/numbers.ts';
  import { inbox, type Item } from '../../lib/inbox.svelte.ts';
  import { go } from '../../lib/router.svelte.ts';
  import { href, toolById, type Tool } from '../../lib/catalog.ts';
  import { MAX_BPM, MIN_BPM, TAP_RESET, TAPS_READ, readTaps, steadiness, tap, tempoName } from '../tuner/metronome.ts';

  let { tool, items: _items }: { tool: Tool; items: Item[] } = $props();

  const w = words({
    en: {
      pad: 'Tap pad',
      tap: 'Tap',
      along: 'in time with the music',
      keys: 'or Space, Enter, any letter',
      more: 'Keep tapping…',
      count: '{n} taps',
      again: 'Tap to start over',
      tempo: 'Tempo',
      first: 'From the second tap.',
      bpm: 'BPM',
      decimal: '{n} BPM',
      plusMinus: '{n} ± {e} BPM',
      halved: 'halved',
      doubled: 'doubled',
      times: '× {f}',
      taps: 'Taps',
      tapsLine: '{n} counted',
      tapsDropped: '{n} counted, {d} left out',
      tapsLast: 'The last {n} gaps count; a missed or doubled tap is left out.',
      steady: 'Steadiness',
      steadyWord: 'Steady',
      fairWord: 'Fairly steady',
      unevenWord: 'Uneven',
      jitter: '±{n} ms a tap',
      waitSteady: 'From the third tap.',
      fix: 'Half or double',
      half: '½×',
      double: '2×',
      halfLabel: 'Halve the tempo',
      doubleLabel: 'Double the tempo',
      fixHint: 'Tapped every other beat, or twice a beat? Fix the reading here.',
      copy: 'Copy BPM',
      metronome: 'Metronome at this tempo',
      outOfRange: 'The metronome goes from {min} to {max} BPM.',
      reset: 'Reset',
      said: '{n} BPM',
    },
    de: {
      pad: 'Tippfläche',
      tap: 'Tippen',
      along: 'im Takt der Musik',
      keys: 'oder Leertaste, Enter, ein Buchstabe',
      more: 'Weiter tippen…',
      count: '{n}-mal getippt',
      again: 'Tippen, um neu zu beginnen',
      tempo: 'Tempo',
      first: 'Ab dem zweiten Tippen.',
      bpm: 'BPM',
      decimal: '{n} BPM',
      plusMinus: '{n} ± {e} BPM',
      halved: 'halbiert',
      doubled: 'verdoppelt',
      times: '× {f}',
      taps: 'Tipper',
      tapsLine: '{n} gezählt',
      tapsDropped: '{n} gezählt, {d} ausgelassen',
      tapsLast: 'Die letzten {n} Abstände zählen; ein verpasster oder doppelter Tipper fällt raus.',
      steady: 'Gleichmaß',
      steadyWord: 'Gleichmäßig',
      fairWord: 'Recht gleichmäßig',
      unevenWord: 'Ungleichmäßig',
      jitter: '±{n} ms je Tipper',
      waitSteady: 'Ab dem dritten Tippen.',
      fix: 'Halb oder doppelt',
      half: '½×',
      double: '2×',
      halfLabel: 'Tempo halbieren',
      doubleLabel: 'Tempo verdoppeln',
      fixHint: 'Nur jeden zweiten Schlag getippt, oder zwei pro Schlag? Hier korrigieren.',
      copy: 'BPM kopieren',
      metronome: 'Metronom in diesem Tempo',
      outOfRange: 'Das Metronom geht von {min} bis {max} BPM.',
      reset: 'Zurücksetzen',
      said: '{n} BPM',
    },
  });

  /** The taps (seconds on the page's clock), and the factor ½× and 2× set. */
  let taps = $state<number[]>([]);
  let factor = $state(1);
  /** Two seconds without a tap: the next one starts over. */
  let resting = $state(false);
  /** The pad lit for a moment by a tap. */
  let lit = $state(false);
  let said = $state('');
  let pad = $state<HTMLButtonElement | null>(null);
  let restTimer: ReturnType<typeof setTimeout> | undefined;
  let litTimer: ReturnType<typeof setTimeout> | undefined;
  /** When the last tap was counted (ms on the page's clock). */
  let lastHit = -Infinity;

  /** ½× and 2× stay within what anyone taps. */
  const LOW = 20;
  const HIGH = 999;
  const mark = $derived(shared.decimal);
  const reading = $derived(readTaps(taps));
  const bpm = $derived(reading ? reading.bpm * factor : null);
  const whole = $derived(bpm === null ? null : Math.round(bpm));
  const error = $derived(reading?.error != null ? reading.error * factor : null);
  const steady = $derived(reading ? steadiness(reading) : null);
  const inRange = $derived(whole !== null && whole >= MIN_BPM && whole <= MAX_BPM);
  const gaps = $derived(Math.max(0, taps.length - 1));

  /** A tap at `ms` on the page's clock (the event's own time stamp, not when the handler ran). */
  function hit(ms: number) {
    const now = ms / 1000;
    const last = taps.at(-1);
    // A second finger, or a key and a click together: one tap.
    if (last !== undefined && now - last < 0.04) return;
    lastHit = performance.now();
    const next = tap(taps, now, TAPS_READ);
    if (next.length === 1) factor = 1;
    taps = next;
    resting = false;
    said = '';
    lit = true;
    clearTimeout(litTimer);
    litTimer = setTimeout(() => (lit = false), 110);
    clearTimeout(restTimer);
    restTimer = setTimeout(() => {
      resting = true;
      // Said once the tapping stops, not at every tap.
      if (whole !== null) said = w('said', { n: whole });
    }, TAP_RESET * 1000);
  }

  function down(e: PointerEvent) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    // No focus ring, no text selection, no long-press menu: just the moment.
    e.preventDefault();
    hit(e.timeStamp);
  }

  /** A click a pointer made was its pointerdown's tap already; one with none before it (a screen
   *  reader's double tap, say) taps. */
  function clicked(e: MouseEvent) {
    e.preventDefault();
    if (e.detail === 0 && performance.now() - lastHit > 300) hit(e.timeStamp);
  }

  function reset() {
    taps = [];
    factor = 1;
    resting = false;
    said = '';
    clearTimeout(restTimer);
    pad?.focus();
  }

  function scale(by: number) {
    factor *= by;
  }

  /** The tempo goes on to the metronome (F-305), as a result goes on to the next tool. */
  const metronome = toolById('tuner');
  function toMetronome() {
    if (!metronome || whole === null || !inRange) return;
    inbox.put([{ text: String(whole) }], { for: metronome.id, from: tool.id });
    void go(href(metronome), { force: true });
  }

  // Space, Enter or a letter taps, as the pad does: not in a field, not where the key is the focused
  // button's own (Space and Enter press a button), not with a modifier or a dialog open.
  const OWN = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';
  const PRESSES = 'button, a, summary, [role="button"], [role="switch"], [role="checkbox"], [role="radio"], [role="tab"]';
  $effect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
      if (document.querySelector('[aria-modal="true"], dialog[open]')) return;
      const target = e.target instanceof Element ? e.target : null;
      if (target?.closest(OWN)) return;
      const press = e.key === ' ' || e.key === 'Enter';
      const letter = e.key.length === 1 && /\p{L}/u.test(e.key);
      if (!press && !letter) return;
      if (press && target && target !== pad && target.closest(PRESSES)) return;
      e.preventDefault();
      if (!e.repeat) hit(e.timeStamp);
    };
    // Space's click comes on its key's release: kept off the pad, so it isn't a second tap.
    const up = (e: KeyboardEvent) => {
      if (e.target === pad && (e.key === ' ' || e.key === 'Enter')) e.preventDefault();
    };
    addEventListener('keydown', key);
    addEventListener('keyup', up);
    return () => {
      removeEventListener('keydown', key);
      removeEventListener('keyup', up);
      clearTimeout(restTimer);
      clearTimeout(litTimer);
    };
  });

  const fmt = (n: number, digits = 1) => formatNumber(n, mark, { min: digits, max: digits, group: false });
  const factorText = $derived(factor === 1 ? '' : factor > 1 ? formatNumber(factor, mark, { max: 0 }) : `1/${formatNumber(1 / factor, mark, { max: 0 })}`);
  const padLine = $derived(taps.length === 0 ? null : resting ? w('again') : taps.length === 1 ? w('more') : w('count', { n: taps.length }));
</script>

<div class="taptempo" data-bpm={bpm === null ? '' : bpm.toFixed(3)} data-taps={taps.length}>
  <section class="reading stack" aria-labelledby="tt-tempo">
    <h2 class="h" id="tt-tempo">{w('tempo')}{#if whole !== null}<em>{tempoName(whole)}</em>{/if}</h2>
    <div class="figure" class:resting>
      <b class="bpm" class:none={whole === null}>{whole ?? '–'}</b>
      <span class="unit">{w('bpm')}</span>
      {#if factor !== 1}<span class="factor">{w('times', { f: factorText })}</span>{/if}
    </div>
    <!-- One line whatever it says, so nothing under it moves while the taps come in. -->
    <p class="exact">
      {#if bpm === null}
        {w('first')}
      {:else if error !== null}
        {w('plusMinus', { n: fmt(bpm), e: fmt(error) })}
      {:else}
        {w('decimal', { n: fmt(bpm) })}
      {/if}
    </p>
  </section>

  <button
    type="button"
    class="pad"
    class:lit
    bind:this={pad}
    aria-label={w('pad')}
    aria-keyshortcuts="Space Enter"
    aria-describedby="tt-tempo"
    onpointerdown={down}
    onclick={clicked}
    oncontextmenu={(e) => e.preventDefault()}
  >
    <Hand aria-hidden="true" />
    <b>{w('tap')}</b>
    <small>{padLine ?? w('along')}</small>
    {#if taps.length === 0}<small class="keys">{w('keys')}</small>{/if}
  </button>

  <div class="more stack">
    <dl class="spec">
      <div>
        <dt>{w('taps')}</dt>
        <dd>
          <span class="m val" data-used={reading?.used ?? 0} data-dropped={reading?.dropped ?? 0}>
            {#if !reading}–{:else if reading.dropped}{w('tapsDropped', { n: reading.used, d: reading.dropped })}{:else}{w('tapsLine', { n: reading.used })}{/if}
          </span>
          <span class="note">{w('tapsLast', { n: TAPS_READ - 1 })}</span>
        </dd>
      </div>
      <div>
        <dt>{w('steady')}</dt>
        <dd>
          {#if reading && steady && reading.jitter !== null}
            <span class="val" data-steady={steady}>
              <b>{steady === 'steady' ? w('steadyWord') : steady === 'fair' ? w('fairWord') : w('unevenWord')}</b>
              <span class="m">{w('jitter', { n: Math.round(reading.jitter) })}</span>
            </span>
          {:else}
            <span class="note">{gaps ? w('waitSteady') : '–'}</span>
          {/if}
        </dd>
      </div>
      <div>
        <dt>{w('fix')}</dt>
        <dd>
          <div class="fixes">
            <button type="button" class="btn" aria-label={w('halfLabel')} disabled={bpm === null || bpm / 2 < LOW} onclick={() => scale(0.5)}>{w('half')}</button>
            <button type="button" class="btn" aria-label={w('doubleLabel')} disabled={bpm === null || bpm * 2 > HIGH} onclick={() => scale(2)}>{w('double')}</button>
          </div>
          <span class="note">{w('fixHint')}</span>
        </dd>
      </div>
    </dl>

    <div class="acts">
      <button type="button" class="btn ink to" disabled={!inRange || !metronome} onclick={toMetronome}>
        {w('metronome')}<ArrowRight aria-hidden="true" />
      </button>
      {#if whole !== null}<CopyButton variant="button" text={String(whole)} label={w('copy')} />{/if}
      <button type="button" class="btn" disabled={!taps.length} onclick={reset}><RotateCcw aria-hidden="true" />{w('reset')}</button>
    </div>
    {#if whole !== null && !inRange}<p class="note">{w('outOfRange', { min: MIN_BPM, max: MAX_BPM })}</p>{/if}
  </div>
</div>
<p class="sr" aria-live="polite">{said}</p>

<style>
  /* On a phone: the tempo, the pad under the thumb, the rest. On a computer the pad at the left, the
     tempo and the rest beside it. */
  .taptempo {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas: 'reading' 'pad' 'more';
    gap: 18px;
    min-width: 0;
  }

  @media (min-width: 760px) {
    .taptempo {
      grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
      grid-template-areas: 'pad reading' 'pad more';
      grid-template-rows: auto 1fr;
      gap: 18px 44px;
      align-items: start;
    }
  }

  .reading {
    grid-area: reading;
    gap: 6px;
  }

  .more {
    grid-area: more;
  }

  .figure {
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 4px 10px;
    min-width: 0;
  }

  .bpm {
    font-size: clamp(76px, 24vw, 128px);
    font-weight: 800;
    letter-spacing: -0.05em;
    line-height: 0.95;
    font-variant-numeric: tabular-nums;
  }

  .bpm.none {
    font-weight: 300;
    color: var(--ink-2);
  }

  .resting .bpm {
    color: var(--ink-2);
  }

  .unit {
    font-family: var(--mono);
    font-size: 15px;
    font-weight: 600;
  }

  .factor {
    padding: 1px 6px;
    background: var(--mark);
    color: var(--mark-ink);
    font-family: var(--mono);
    font-size: 13px;
    font-weight: 700;
  }

  .exact {
    font-family: var(--mono);
    font-size: 14px;
    color: var(--ink-2);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .pad {
    grid-area: pad;
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 8px;
    width: 100%;
    min-height: min(46dvh, 380px);
    padding: 24px;
    border: 1.5px solid var(--ink);
    border-radius: 2px;
    background: var(--sunk);
    color: var(--ink);
    text-align: center;
    cursor: pointer;
    touch-action: manipulation;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
    -webkit-tap-highlight-color: transparent;
  }

  @media (min-width: 760px) {
    .pad {
      min-height: 440px;
    }
  }

  .pad :global(svg) {
    width: 30px;
    height: 30px;
  }

  .pad b {
    font-size: clamp(28px, 7vw, 40px);
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1.1;
  }

  .pad small {
    max-width: 30ch;
    font-size: 15px;
    color: inherit;
    opacity: 0.8;
  }

  .pad .keys {
    font-family: var(--mono);
    font-size: 11px;
    text-transform: uppercase;
  }

  /* Touch screens have no keys to press. */
  @media (hover: none) and (pointer: coarse) {
    .pad .keys {
      display: none;
    }
  }

  /* A tap lights the pad for a moment: a fill, not a movement, so it shows with reduced motion too. */
  .pad.lit {
    background: var(--ink);
    color: var(--bg);
  }

  .pad:focus-visible {
    outline: 2px solid var(--ink);
    outline-offset: 3px;
  }

  .val {
    display: inline-flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 4px 10px;
    font-size: 15px;
  }

  .val .m,
  span.m.val {
    font-family: var(--mono);
    font-size: 13px;
  }

  .fixes {
    display: flex;
    gap: 8px;
  }

  .fixes .btn {
    min-width: 56px;
    min-height: 44px;
    font-family: var(--mono);
    font-size: 15px;
  }

  .acts {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .acts .btn {
    min-height: 44px;
  }

  .to {
    flex: 1 1 100%;
  }
</style>
