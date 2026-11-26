<!--
  F-804 Ring light: the screen as a soft light for a video call, 2,700 to 6,500 K (ringlight.ts turns
  a temperature into sRGB) at 20 to 100 % of the colour's level. The whole screen (in full screen
  where the browser allows it), or a frame along the edges, for a laptop whose camera sits on top:
  the call's window goes in front of the dark middle. The screen stays on while it's lit (asked again
  when the page shows again); the controls fade after a few seconds and come back on a tap, a mouse
  move or a key; Escape leaves. The temperature, the brightness and the shape are kept.
-->
<script lang="ts">
  import { untrack, flushSync, tick } from 'svelte';
  import { Lightbulb, X, Square, Frame } from '@lucide/svelte';
  import Seg from '../../components/kit/Seg.svelte';
  import { words } from '../../lib/i18n.svelte.ts';
  import { remember } from '../../lib/memory.svelte.ts';
  import { formatNumber } from '../../lib/numbers.ts';
  import { shared } from '../../lib/settings.svelte.ts';
  import { Awake, canFullscreen, enterFullscreen, exitFullscreen, onFullscreenChange } from '../../lib/awake.svelte.ts';
  import { lockScroll } from '../../../vendor/ewo/elements/scroll-lock.js';
  import { cycleTab } from '../devicetest/cycle.ts';
  import { MIN_K, MAX_K, STEP_K, MIN_LEVEL, MAX_LEVEL, STEP_LEVEL, lightRgb, css, clampTo, feel } from './ringlight.ts';

  const w = words({
    en: {
      light: 'The light',
      temperature: 'Colour',
      kelvin: '{k} K',
      kelvinLong: '{k} kelvin, {feel}',
      warm: 'warm',
      neutral: 'neutral',
      cool: 'cool',
      brightness: 'Brightness',
      percent: '{n} %',
      shape: 'Shape',
      full: 'Whole screen',
      frame: 'Frame',
      frameHint: 'A frame along the edges: put the call’s window in front of the dark middle.',
      fullHint: 'The whole screen lights you, in full screen where the browser allows it.',
      on: 'Turn on',
      off: 'Turn off',
      warmer: 'Warmer',
      cooler: 'Cooler',
      stage: 'Ring light',
      keys: 'While it’s on: a tap brings the controls back, the left and right arrow keys change the colour, ↑ and ↓ the brightness, Esc turns it off.',
      screen: 'A page can’t turn up the screen itself: set the device’s brightness high (on an iPhone in Control Centre), then dim it here.',
      lockOn: 'The screen stays on while the light is on.',
      lockOff: 'This browser can’t keep the screen on: keep it awake yourself.',
      lockDenied: 'The browser didn’t let the screen stay on: keep it awake yourself.',
      hint: 'Tap for the controls · Esc turns it off',
    },
    de: {
      light: 'Das Licht',
      temperature: 'Farbe',
      kelvin: '{k} K',
      kelvinLong: '{k} Kelvin, {feel}',
      warm: 'warm',
      neutral: 'neutral',
      cool: 'kühl',
      brightness: 'Helligkeit',
      percent: '{n} %',
      shape: 'Form',
      full: 'Ganzer Bildschirm',
      frame: 'Rahmen',
      frameHint: 'Ein Rahmen an den Rändern: schieb das Fenster des Calls vor die dunkle Mitte.',
      fullHint: 'Der ganze Bildschirm leuchtet dich an, im Vollbild, wo der Browser es erlaubt.',
      on: 'Einschalten',
      off: 'Ausschalten',
      warmer: 'Wärmer',
      cooler: 'Kühler',
      stage: 'Ringlicht',
      keys: 'Wenn es an ist: ein Tippen holt die Regler zurück, die Pfeiltasten nach links und rechts ändern die Farbe, ↑ und ↓ die Helligkeit, Esc schaltet aus.',
      screen: 'Eine Seite kann den Bildschirm nicht selbst heller machen: stell die Helligkeit des Geräts hoch (beim iPhone im Kontrollzentrum) und dimm hier.',
      lockOn: 'Der Bildschirm bleibt an, solange das Licht an ist.',
      lockOff: 'Dieser Browser kann den Bildschirm nicht anlassen: halt ihn selbst wach.',
      lockDenied: 'Der Browser hat den Bildschirm nicht anlassen wollen: halt ihn selbst wach.',
      hint: 'Tippen für die Regler · Esc schaltet aus',
    },
  });

  type Shape = 'full' | 'frame';
  // The light as it was set is kept.
  const o = remember('ringlight', { kelvin: 4500, level: 100, shape: 'full' as Shape });
  untrack(() => {
    o.kelvin = clampTo(o.kelvin, MIN_K, MAX_K, STEP_K);
    o.level = clampTo(o.level, MIN_LEVEL, MAX_LEVEL, STEP_LEVEL);
    if (o.shape !== 'full' && o.shape !== 'frame') o.shape = 'full';
  });

  const mark = $derived(shared.decimal);
  const colour = $derived(css(lightRgb(o.kelvin, o.level)));
  const kText = $derived(w('kelvin', { k: formatNumber(o.kelvin, mark, { max: 0 }) }));
  const kLong = $derived(w('kelvinLong', { k: formatNumber(o.kelvin, mark, { max: 0 }), feel: w(feel(o.kelvin)) }));

  // The colour rule runs through the light's own colours, warm to cool.
  const ramp = `linear-gradient(90deg, ${css(lightRgb(MIN_K, 100))}, ${css(lightRgb((MIN_K + MAX_K) / 2, 100))}, ${css(lightRgb(MAX_K, 100))})`;

  function setK(k: number) {
    o.kelvin = clampTo(k, MIN_K, MAX_K, STEP_K);
    if (lit) reveal();
  }

  function setLevel(l: number) {
    o.level = clampTo(l, MIN_LEVEL, MAX_LEVEL, STEP_LEVEL);
    if (lit) reveal();
  }

  // ── On ─────────────────────────────────────────────────────────────────────────────────────

  let lit = $state(false);
  let shownBar = $state(true);
  let stage = $state<HTMLDivElement>();
  let onButton = $state<HTMLButtonElement>();
  let idleTimer: ReturnType<typeof setTimeout> | undefined;
  let unlock: (() => void) | null = null;
  const awake = new Awake();

  function turnOn() {
    if (lit) return;
    lit = true;
    flushSync();
    unlock = lockScroll();
    void awake.set(true);
    // Full screen straight from the tap; a frame stays in the window, so the call can sit in front.
    if (o.shape === 'full' && stage && canFullscreen()) void enterFullscreen(stage);
    stage?.focus({ preventScroll: true });
    reveal();
  }

  function turnOff() {
    if (!lit) return;
    lit = false;
    clearTimeout(idleTimer);
    shownBar = true;
    unlock?.();
    unlock = null;
    void awake.set(false);
    void exitFullscreen()
      .then(() => tick())
      .then(() => onButton?.focus({ preventScroll: true }));
  }

  /** The controls come back, and fade again after a moment. */
  function reveal() {
    shownBar = true;
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      if (lit) shownBar = false;
    }, 3000);
  }

  // A mouse that really moves brings the controls back (browsers send moves that go nowhere).
  let mouseAt = '';
  function moved(e: PointerEvent) {
    if (e.pointerType !== 'mouse') return;
    const at = `${Math.round(e.clientX)},${Math.round(e.clientY)}`;
    if (at === mouseAt) return;
    const first = !mouseAt;
    mouseAt = at;
    if (!first) reveal();
  }

  function key(e: KeyboardEvent) {
    if (!lit) return;
    e.stopPropagation();
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const inRange = e.target instanceof HTMLInputElement && e.target.type === 'range';
    reveal();
    switch (e.key) {
      case 'Escape':
        e.preventDefault();
        turnOff();
        break;
      case 'ArrowLeft':
        if (inRange) return;
        e.preventDefault();
        setK(o.kelvin - STEP_K);
        break;
      case 'ArrowRight':
        if (inRange) return;
        e.preventDefault();
        setK(o.kelvin + STEP_K);
        break;
      case 'ArrowUp':
        if (inRange) return;
        e.preventDefault();
        setLevel(o.level + STEP_LEVEL);
        break;
      case 'ArrowDown':
        if (inRange) return;
        e.preventDefault();
        setLevel(o.level - STEP_LEVEL);
        break;
      case 'Tab':
        if (stage) cycleTab(e, stage);
        break;
    }
  }

  $effect(() => {
    // Ahead of the page's own keys, so Esc turns the light off instead of leaving the tool.
    addEventListener('keydown', key, true);
    const offFs = onFullscreenChange((on) => {
      if (!on && lit && o.shape === 'full') turnOff();
    });
    return () => {
      removeEventListener('keydown', key, true);
      offFs();
      clearTimeout(idleTimer);
      unlock?.();
      unlock = null;
      void exitFullscreen();
      awake.destroy();
    };
  });

  const canLock = typeof navigator !== 'undefined' && 'wakeLock' in navigator;
</script>

{#snippet sliders(id: string)}
  <div class="slide">
    <label class="m" for="{id}-k">{w('temperature')}</label>
    <input id="{id}-k" class="range warmth" style:--ramp={ramp} type="range" min={MIN_K} max={MAX_K} step={STEP_K} value={o.kelvin} aria-valuetext={kLong} oninput={(e) => setK(Number(e.currentTarget.value))} />
    <b class="val m" data-kelvin={o.kelvin}>{kText}</b>
  </div>
  <div class="slide">
    <label class="m" for="{id}-l">{w('brightness')}</label>
    <input id="{id}-l" class="range" type="range" min={MIN_LEVEL} max={MAX_LEVEL} step={STEP_LEVEL} value={o.level} aria-valuetext={w('percent', { n: o.level })} oninput={(e) => setLevel(Number(e.currentTarget.value))} />
    <b class="val m" data-level={o.level}>{w('percent', { n: o.level })}</b>
  </div>
{/snippet}

<div class="cols">
  <div class="stack">
    <figure class="plate">
      <div class="frame preview" class:ring={o.shape === 'frame'} style:--light={colour} aria-hidden="true"><i></i></div>
      <figcaption>
        <code data-colour={colour}>{kText} · {w('percent', { n: o.level })}</code>
        <span>{w(feel(o.kelvin))}</span>
        <span>{o.shape === 'full' ? w('full') : w('frame')}</span>
      </figcaption>
    </figure>
    <button type="button" class="btn ink go" bind:this={onButton} onclick={turnOn}><Lightbulb aria-hidden="true" />{w('on')}</button>
    <p class="note">{w('keys')}</p>
  </div>

  <div class="stack">
    <h2 class="h">{w('light')}</h2>
    <div class="controls">{@render sliders('rl')}</div>
    <dl class="spec">
      <div>
        <dt>{w('shape')}</dt>
        <dd>
          <Seg
            label={w('shape')}
            value={o.shape}
            options={[
              { value: 'full', label: w('full') },
              { value: 'frame', label: w('frame') },
            ]}
            onchange={(v) => (o.shape = v)}
          />
          <span class="note">{o.shape === 'full' ? w('fullHint') : w('frameHint')}</span>
        </dd>
      </div>
    </dl>
    <p class="note">{w('screen')}</p>
    <p class="note">{awake.note === 'denied' ? w('lockDenied') : canLock ? w('lockOn') : w('lockOff')}</p>
  </div>
</div>

{#if lit}
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <div
    class="stage"
    class:ring={o.shape === 'frame'}
    class:idle={!shownBar}
    style:--light={colour}
    role="dialog"
    aria-modal="true"
    aria-label={w('stage')}
    tabindex="-1"
    bind:this={stage}
    onpointermove={moved}
    onpointerdown={reveal}
  >
    <div class="glow" aria-hidden="true"></div>
    <div class="bar" class:hide={!shownBar}>
      {@render sliders('stage')}
      <div class="shape">
        <button type="button" class="key" aria-label={w('full')} title={w('full')} aria-pressed={o.shape === 'full'} onclick={() => (o.shape = 'full')}><Square aria-hidden="true" /></button>
        <button type="button" class="key" aria-label={w('frame')} title={w('frame')} aria-pressed={o.shape === 'frame'} onclick={() => (o.shape = 'frame')}><Frame aria-hidden="true" /></button>
        <button type="button" class="key off" aria-label={w('off')} title={w('off')} onclick={turnOff}><X aria-hidden="true" /></button>
      </div>
    </div>
    <p class="hint m" class:hide={!shownBar} aria-hidden="true">{w('hint')}</p>
  </div>
{/if}

<style>
  /* ── The preview ── */

  /* 16 : 10 from the plate's width. (Not aspect-ratio: WebKit keeps the grid row's old height when
     the window narrows and widens again, and the preview spills over the button.) */
  .plate {
    container-type: inline-size;
  }

  .preview {
    width: 100%;
    height: calc(100cqw * 10 / 16);
    background: var(--light);
  }

  .preview.ring {
    background: var(--sunk);
  }

  .preview.ring i {
    position: absolute;
    inset: 0;
    border: 22px solid var(--light);
  }

  .go {
    min-height: 48px;
    font-size: 16px;
  }

  .go :global(svg) {
    width: 18px;
    height: 18px;
  }

  .controls {
    display: grid;
    gap: 6px;
  }

  /* A slider: its words, the rule, the value. */
  .slide {
    display: grid;
    grid-template-columns: 88px minmax(0, 1fr) 7ch;
    align-items: center;
    gap: 12px;
    min-width: 0;
  }

  .slide label {
    font-size: 10px;
    text-transform: uppercase;
    color: var(--ink-2);
  }

  .slide .val {
    font-size: 13px;
    text-align: right;
    white-space: nowrap;
  }

  /* An ink rule with a highlighter knob: the choice. The colour's rule runs warm to cool. */
  .range {
    -webkit-appearance: none;
    appearance: none;
    width: 100%;
    min-width: 0;
    height: 44px;
    margin: 0;
    background: transparent;
    touch-action: pan-y;
  }

  .range::-webkit-slider-runnable-track {
    height: 2px;
    background: var(--ink);
  }

  .range::-webkit-slider-thumb {
    -webkit-appearance: none;
    width: 22px;
    height: 22px;
    margin-top: -10px;
    background: var(--mark);
    border: 1.5px solid var(--ink);
    border-radius: 0;
  }

  .range::-moz-range-track {
    height: 2px;
    background: var(--ink);
  }

  .range::-moz-range-thumb {
    width: 20px;
    height: 20px;
    background: var(--mark);
    border: 1.5px solid var(--ink);
    border-radius: 0;
  }

  .warmth::-webkit-slider-runnable-track {
    height: 6px;
    background: var(--ramp);
    border: 1px solid var(--ink);
  }

  .warmth::-webkit-slider-thumb {
    margin-top: -9px;
  }

  .warmth::-moz-range-track {
    height: 6px;
    background: var(--ramp);
    border: 1px solid var(--ink);
  }

  /* ── On: the light over the whole window ── */

  .stage {
    position: fixed;
    inset: 0;
    z-index: 100;
    color-scheme: dark;
    background: var(--light);
    color: var(--ink);
    overflow: hidden;
    touch-action: none;
    overscroll-behavior: contain;
    outline: none;
    user-select: none;
    -webkit-user-select: none;
  }

  .stage.idle {
    cursor: none;
  }

  /* A frame: the light along the edges, the middle dark for the call's window. */
  .stage.ring {
    background: var(--sunk);
  }

  .stage.ring .glow {
    position: absolute;
    inset: 0;
    border: clamp(44px, 13vmin, 150px) solid var(--light);
    pointer-events: none;
  }

  .bar {
    position: absolute;
    left: 50%;
    bottom: calc(env(safe-area-inset-bottom) + 18px);
    translate: -50% 0;
    width: min(calc(100% - 24px), 520px);
    display: grid;
    gap: 2px;
    padding: 8px 14px 10px;
    background: var(--card);
    border: 1px solid var(--rule);
    border-radius: 2px;
    transition: opacity 0.35s ease;
  }

  .stage.ring .bar {
    bottom: 50%;
    translate: -50% 50%;
    width: min(calc(100% - 2 * clamp(44px, 13vmin, 150px) - 24px), 520px);
  }

  /* A narrow screen has no room inside the frame: the controls lie over it while they're shown. */
  @media (max-width: 600px) {
    .stage.ring .bar {
      width: min(calc(100% - 24px), 520px);
    }
  }

  .bar .slide {
    grid-template-columns: 76px minmax(0, 1fr) 7ch;
  }

  .bar.hide,
  .hint.hide {
    opacity: 0;
    pointer-events: none;
  }

  .shape {
    display: flex;
    justify-content: flex-end;
    gap: 6px;
    padding-top: 4px;
  }

  .key {
    width: 44px;
    height: 44px;
    display: grid;
    place-items: center;
    border: 1.5px solid var(--rule);
    border-radius: 2px;
    color: var(--ink);
  }

  .key[aria-pressed='true'] {
    border-color: var(--ink);
  }

  .key.off {
    margin-left: 10px;
  }

  .key :global(svg) {
    width: 18px;
    height: 18px;
  }

  @media (hover: hover) and (pointer: fine) {
    .key:hover {
      border-color: var(--ink);
    }
  }

  .hint {
    position: absolute;
    top: calc(env(safe-area-inset-top) + 14px);
    left: 50%;
    translate: -50% 0;
    padding: 6px 10px;
    background: var(--card);
    border: 1px solid var(--rule);
    border-radius: 2px;
    white-space: nowrap;
    transition: opacity 0.35s ease;
    font-size: 12px;
  }

  @media (prefers-reduced-motion: reduce) {
    .bar,
    .hint {
      transition: none;
    }
  }
</style>
