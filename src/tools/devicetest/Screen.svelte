<!--
  The Screen check: white, black, red, green, blue, 50 % grey and a ramp, each over the whole screen.
  A tap, a click, Space or → goes on, ← goes back, Escape or the last field closes. The field's name
  and the way out show for a moment at each step, then get out of the way of the pixels.
-->
<script lang="ts">
  import { flushSync } from 'svelte';
  import { X } from '@lucide/svelte';
  import { words } from '../../lib/i18n.svelte.ts';
  import Stage from './Stage.svelte';
  import { FIELDS, stepField } from './devicetest.ts';

  const w = words({
    en: {
      show: 'Show the colours',
      again: 'Show them again',
      look: 'Look closely at each one: a dot that stays dark, bright or coloured is a dead or stuck pixel; blotches or a glow at the edges show a tired panel; steps in the ramp are banding.',
      how: 'A tap, a click, Space or the right arrow key goes on; the left one goes back; Esc closes.',
      stage: 'Screen test',
      step: '{n} of {total} · {name}',
      close: 'Close',
      white: 'White',
      black: 'Black',
      red: 'Red',
      green: 'Green',
      blue: 'Blue',
      grey: '50 % grey',
      gradient: 'Black to white',
      seen: 'All {n} seen.',
    },
    de: {
      show: 'Farben zeigen',
      again: 'Noch mal zeigen',
      look: 'Schau dir jede genau an: ein Punkt, der dunkel, hell oder farbig bleibt, ist ein toter oder hängender Pixel; Flecken oder ein Schimmer an den Rändern zeigen ein müdes Panel; Stufen im Verlauf sind Banding.',
      how: 'Tippen, Klicken, Leertaste oder Pfeil nach rechts geht weiter; Pfeil nach links zurück; Esc schließt.',
      stage: 'Bildschirmtest',
      step: '{n} von {total} · {name}',
      close: 'Schließen',
      white: 'Weiß',
      black: 'Schwarz',
      red: 'Rot',
      green: 'Grün',
      blue: 'Blau',
      grey: '50 % Grau',
      gradient: 'Schwarz bis Weiß',
      seen: 'Alle {n} gesehen.',
    },
  });

  let open = $state(false);
  let at = $state(0);
  let seen = $state(false);
  let chrome = $state(true);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let button = $state<HTMLButtonElement>();

  function show() {
    at = 0;
    open = true;
    flushSync();
    flash();
  }

  function close() {
    if (!open) return;
    clearTimeout(timer);
    open = false;
    queueMicrotask(() => button?.focus({ preventScroll: true }));
  }

  /** The name and the way out, for a moment. */
  function flash() {
    chrome = true;
    clearTimeout(timer);
    timer = setTimeout(() => (chrome = false), 1600);
  }

  function step(by: 1 | -1) {
    const next = stepField(at, by);
    if (next === null) {
      seen = true;
      close();
      return;
    }
    at = next;
    flash();
  }

  function key(e: KeyboardEvent) {
    if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'Enter' || e.key === 'PageDown') {
      if (e.target instanceof Element && e.target.closest('button')) return;
      e.preventDefault();
      step(1);
    } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
      e.preventDefault();
      step(-1);
    }
  }

  // A tap on the field (not a drag that scrolls nothing) goes on.
  let press: { x: number; y: number } | null = null;
  function down(e: PointerEvent) {
    press = { x: e.clientX, y: e.clientY };
  }
  function up(e: PointerEvent) {
    if (!press) return;
    const tap = Math.hypot(e.clientX - press.x, e.clientY - press.y) < 12;
    press = null;
    if (tap) step(1);
  }

  $effect(() => () => clearTimeout(timer));
</script>

<p class="note">{w('look')}</p>
<p class="note">{w('how')}</p>
<button type="button" class="btn ink" bind:this={button} onclick={show}>{seen ? w('again') : w('show')}</button>
{#if seen}<p class="note" role="status">{w('seen', { n: FIELDS.length })}</p>{/if}

{#if open}
  <Stage label={w('stage')} onclose={close} onkey={key}>
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="field-paint" data-field={FIELDS[at].id} style:background={FIELDS[at].paint} onpointerdown={down} onpointerup={up}></div>
    <div class="chrome" class:hide={!chrome}>
      <span class="m">{w('step', { n: at + 1, total: FIELDS.length, name: w(FIELDS[at].id) })}</span>
      <button type="button" class="x" aria-label={w('close')} title={w('close')} onclick={close}><X aria-hidden="true" /></button>
    </div>
  </Stage>
{/if}

<style>
  .field-paint {
    position: absolute;
    inset: 0;
    cursor: pointer;
  }

  /* Drawn on a card of its own, dark, so it reads on every field. */
  .chrome {
    position: absolute;
    top: calc(env(safe-area-inset-top) + 12px);
    right: calc(env(safe-area-inset-right) + 12px);
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 4px 4px 4px 12px;
    color-scheme: dark;
    background: var(--card);
    color: var(--ink);
    border: 1px solid var(--rule);
    border-radius: 2px;
    transition: opacity 0.3s ease;
  }

  .chrome.hide {
    opacity: 0;
    pointer-events: none;
  }

  .chrome .m {
    font-size: 12px;
    white-space: nowrap;
  }

  .x {
    width: 40px;
    height: 40px;
    display: grid;
    place-items: center;
    color: var(--ink);
  }

  .x :global(svg) {
    width: 18px;
    height: 18px;
  }

  @media (prefers-reduced-motion: reduce) {
    .chrome {
      transition: none;
    }
  }
</style>
