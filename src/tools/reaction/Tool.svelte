<!--
  F-806 Reaction time: tap, click or press Space when the field turns yellow. The wait is drawn
  fairly from crypto (1.5 to 5 s); a press before the change says so and that round repeats. A time
  runs from the frame the change was shown (the animation frame's timestamp right after it) to the
  input event's timeStamp. Five rounds, each listed, then the median and the best. Nothing is kept
  between visits.
-->
<script lang="ts">
  import { flushSync } from 'svelte';
  import { RotateCcw } from '@lucide/svelte';
  import { words } from '../../lib/i18n.svelte.ts';
  import { formatNumber } from '../../lib/numbers.ts';
  import { shared } from '../../lib/settings.svelte.ts';
  import { ROUNDS, delayMs, reactionMs, median, best } from './reaction.ts';

  const w = words({
    en: {
      field: 'Reaction field',
      start: 'Tap, click or press Space to start',
      startHint: 'Wait for yellow, then be quick.',
      wait: 'Wait for yellow…',
      go: 'Now',
      early: 'Too early',
      earlyHint: 'This round again: tap when you’re ready.',
      paused: 'Paused while the page was hidden',
      pausedHint: 'This round again: tap when you’re ready.',
      next: 'Tap for round {n}',
      doneHint: 'Tap to start again.',
      rounds: 'Rounds',
      round: 'Round {n}',
      median: 'Median',
      best: 'Best',
      again: 'Start again',
      after: 'After five rounds',
      about: 'A screen adds its own delay (a frame, about 8 to 17 ms), and so does a wireless mouse or keyboard. Nothing is kept: the times go when you leave.',
      ms: '{n} ms',
      said: 'Round {n}: {t} milliseconds',
    },
    de: {
      field: 'Reaktionsfeld',
      start: 'Tippe, klicke oder drück die Leertaste zum Start',
      startHint: 'Warte auf Gelb, dann sei schnell.',
      wait: 'Warte auf Gelb…',
      go: 'Jetzt',
      early: 'Zu früh',
      earlyHint: 'Diese Runde noch mal: tipp, wenn du bereit bist.',
      paused: 'Pausiert, weil die Seite verdeckt war',
      pausedHint: 'Diese Runde noch mal: tipp, wenn du bereit bist.',
      next: 'Tipp für Runde {n}',
      doneHint: 'Tipp, um neu anzufangen.',
      rounds: 'Runden',
      round: 'Runde {n}',
      median: 'Median',
      best: 'Bestzeit',
      again: 'Neu anfangen',
      after: 'Nach fünf Runden',
      about: 'Ein Bildschirm bringt eine eigene Verzögerung mit (ein Bild, etwa 8 bis 17 ms), eine Funkmaus oder -tastatur auch. Nichts wird behalten: die Zeiten gehen, wenn du gehst.',
      ms: '{n} ms',
      said: 'Runde {n}: {t} Millisekunden',
    },
  });

  type Phase = 'idle' | 'wait' | 'go' | 'early' | 'paused' | 'shown' | 'done';
  let phase = $state<Phase>('idle');
  let times = $state<number[]>([]);
  let last = $state<number | null>(null);
  let said = $state('');

  let timer: ReturnType<typeof setTimeout> | undefined;
  let frame = 0;
  /** The timestamp of the frame that showed the change; null until it has been drawn. */
  let shownAt: number | null = null;

  const mark = $derived(shared.decimal);
  const ms = (n: number) => w('ms', { n: formatNumber(n, mark, { max: 0 }) });
  const done = $derived(times.length >= ROUNDS);
  const mid = $derived(done ? median(times) : NaN);
  const fastest = $derived(done ? best(times) : NaN);

  function arm() {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    shownAt = null;
    phase = 'wait';
    timer = setTimeout(turn, delayMs());
  }

  /** The field turns: drawn now, and the frame that shows it is when the time starts. */
  function turn() {
    phase = 'go';
    flushSync();
    frame = requestAnimationFrame((ts) => (shownAt = ts));
  }

  /** A tap, a click or Space, with the moment the browser saw it. */
  function press(at: number) {
    switch (phase) {
      case 'idle':
      case 'early':
      case 'paused':
      case 'shown':
        arm();
        break;
      case 'done':
        times = [];
        last = null;
        arm();
        break;
      case 'wait':
        clearTimeout(timer);
        phase = 'early';
        break;
      case 'go': {
        const t = reactionMs(shownAt, at);
        cancelAnimationFrame(frame);
        if (t === null) {
          phase = 'early';
          break;
        }
        last = t;
        times = [...times, t];
        said = w('said', { n: times.length, t });
        phase = times.length >= ROUNDS ? 'done' : 'shown';
        break;
      }
    }
  }

  function down(e: PointerEvent) {
    if (e.button !== 0) return;
    e.preventDefault();
    press(e.timeStamp);
  }

  function key(e: KeyboardEvent) {
    if (e.key !== ' ' && e.key !== 'Spacebar' && e.key !== 'Enter') return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const target = e.target instanceof Element ? e.target : null;
    // Space anywhere on the tool, Enter on the field; other buttons and fields keep their keys.
    const onField = target?.closest('.arena');
    if (!onField && (e.key === 'Enter' || target?.closest('button, a, input, textarea, select, [contenteditable], [role="radio"], [role="switch"]'))) return;
    e.preventDefault();
    if (e.repeat) return;
    press(e.timeStamp);
  }

  function reset() {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    times = [];
    last = null;
    said = '';
    phase = 'idle';
  }

  $effect(() => {
    addEventListener('keydown', key);
    // A hidden page throttles its timers: the round in progress starts again.
    const hide = () => {
      if (document.visibilityState === 'hidden' && (phase === 'wait' || phase === 'go')) {
        clearTimeout(timer);
        cancelAnimationFrame(frame);
        phase = 'paused';
      }
    };
    document.addEventListener('visibilitychange', hide);
    return () => {
      removeEventListener('keydown', key);
      document.removeEventListener('visibilitychange', hide);
      clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  });
</script>

<div class="cols">
  <div class="stack">
    <button type="button" class="arena" data-phase={phase} aria-label={w('field')} onpointerdown={down} onclick={(e) => e.preventDefault()}>
      {#if phase === 'idle'}
        <b>{w('start')}</b>
        <small>{w('startHint')}</small>
      {:else if phase === 'wait'}
        <b>{w('wait')}</b>
      {:else if phase === 'go'}
        <b class="now">{w('go')}</b>
      {:else if phase === 'early'}
        <b>{w('early')}</b>
        <small>{w('earlyHint')}</small>
      {:else if phase === 'paused'}
        <b>{w('paused')}</b>
        <small>{w('pausedHint')}</small>
      {:else if phase === 'shown' && last !== null}
        <b class="time" data-time={last}>{ms(last)}</b>
        <small>{w('next', { n: times.length + 1 })}</small>
      {:else if phase === 'done' && last !== null}
        <b class="time" data-time={last}>{ms(last)}</b>
        <small>{w('doneHint')}</small>
      {/if}
    </button>
    <p class="note">{w('about')}</p>
  </div>

  <div class="stack">
    <h2 class="h">{w('rounds')}<em>{times.length} / {ROUNDS}</em></h2>
    <ol class="rounds">
      {#each { length: ROUNDS } as _, i (i)}
        {@const t = times[i]}
        <li class:on={t !== undefined && done && t === fastest}>
          <span class="m">{w('round', { n: i + 1 })}</span>
          <span class="t" data-round={t ?? ''}>{t === undefined ? '–' : ms(t)}</span>
        </li>
      {/each}
    </ol>
    <dl class="spec">
      <div>
        <dt>{w('median')}</dt>
        <dd>
          {#if done}
            <div class="big"><b data-median={mid}>{ms(mid)}</b></div>
          {:else}
            <span class="note">{w('after')}</span>
          {/if}
        </dd>
      </div>
      <div>
        <dt>{w('best')}</dt>
        <dd>
          {#if done}
            <div class="big"><b data-best={fastest}>{ms(fastest)}</b></div>
          {:else}
            <span class="note">{w('after')}</span>
          {/if}
        </dd>
      </div>
    </dl>
    {#if times.length}
      <button type="button" class="btn again" onclick={reset}><RotateCcw aria-hidden="true" />{w('again')}</button>
    {/if}
  </div>
</div>
<p class="sr" aria-live="polite">{said}</p>

<style>
  /* The field: a square of light that turns. Waiting is the sunk ground, go the one yellow, too
     early the warning colour. */
  .arena {
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 10px;
    width: 100%;
    min-height: min(58dvh, 460px);
    padding: 24px;
    border: 1.5px solid var(--ink);
    border-radius: 2px;
    background: var(--sunk);
    color: var(--ink);
    text-align: center;
    touch-action: manipulation;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
    -webkit-tap-highlight-color: transparent;
  }

  .arena b {
    font-size: clamp(22px, 5vw, 34px);
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1.1;
    max-width: 18ch;
    text-wrap: balance;
  }

  .arena small {
    font-size: 15px;
    color: inherit;
    opacity: 0.8;
    max-width: 32ch;
  }

  .arena .now {
    font-size: clamp(44px, 12vw, 88px);
  }

  .arena .time {
    font-size: clamp(44px, 11vw, 80px);
    font-variant-numeric: tabular-nums;
    max-width: none;
  }

  .arena[data-phase='go'] {
    background: var(--mark);
    border-color: var(--mark);
    color: var(--mark-ink);
  }

  .arena[data-phase='early'] {
    background: var(--bad);
    border-color: var(--bad);
    color: var(--bg);
  }

  .arena:focus-visible {
    outline: 2px solid var(--ink);
    outline-offset: 3px;
  }

  .rounds {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
  }

  .rounds li {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
    padding: 9px 0;
    border-bottom: 1px solid var(--rule);
  }

  .rounds .m {
    color: var(--ink-2);
    text-transform: uppercase;
    font-size: 10px;
  }

  .rounds .t {
    font-size: 17px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }

  /* The best round: the column's one mark. */
  .rounds li.on .t {
    background: var(--mark);
    color: var(--mark-ink);
    padding: 0 5px;
  }

  .again {
    justify-self: start;
  }
</style>
