<!--
  A colour to pick: one button with the swatch, the hex in mono and the picker's mark, that opens
  Folio's <ewo-colour-picker> (an area to drag, a hue strip, the hex to type or paste, the screen's
  eyedropper where the browser has one) in a panel: under the button on a computer, the screen's
  width below it on a phone. Done, a tap outside or Esc closes it; the colour changes as it's
  dragged. The words are for screen readers (the spec row's label is beside it, or the tool's own
  words around it); a tool keeps its own presets next to it.

  `caption` puts a word on the button where it's one choice among presets ("Own"), `chosen` gives it
  the marker ring a chosen preset has, `bare` leaves the hex out (beside a field that shows the
  colour), `onopen` hears the panel open.

  A native colour field mirrors the value, out of sight and out of the tab order: the tests fill it
  by its label (`getByLabel(label).fill('#1d6b3a')`), as they did when it was the picker.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import { Palette } from '@lucide/svelte';
  import '../../../vendor/ewo/elements/colour-picker.js';
  import { words } from '../../lib/i18n.svelte.ts';

  interface Props {
    /** '#rrggbb'; anything else shows white. */
    value: string;
    /** For screen readers (the button says it with the hex), and the button's title. */
    label: string;
    oninput: (hex: string) => void;
    id?: string;
    /** A word on the button, where it's one choice among presets ("Own"). */
    caption?: string;
    /** The swatch and the mark only, beside a field that shows the colour. */
    bare?: boolean;
    /** The colour in use: the marker ring, as on a chosen preset. */
    chosen?: boolean;
    /** The panel opened. */
    onopen?: () => void;
  }

  let { value, label, oninput, id, caption, bare = false, chosen = false, onopen }: Props = $props();

  const w = words({
    en: { done: 'Done' },
    de: { done: 'Fertig' },
  });

  const panelId = $props.id();
  // The panel is named by its button ("Light ground: #FFF8E7"), not by `label` alone: the mirror
  // field keeps that name to itself.
  const triggerId = $derived(id ?? `${panelId}-button`);
  const hex = $derived(/^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : '#ffffff');

  let open = $state(false);
  let box = $state<HTMLElement>();
  let trigger = $state<HTMLButtonElement>();
  let panel = $state<HTMLElement>();
  let picker = $state<HTMLElement>();

  async function show() {
    if (open) return;
    open = true;
    onopen?.();
    await tick();
    if (!panel) return;
    if (panel.showPopover && !panel.matches(':popover-open')) panel.showPopover();
    place();
    if (document.documentElement.clientWidth < 760) panel.scrollIntoView({ block: 'nearest' });
    picker?.focus({ preventScroll: true });
  }

  function hide(back = false) {
    if (!open) return;
    if (panel?.hidePopover && panel.matches(':popover-open')) panel.hidePopover();
    open = false;
    if (back) trigger?.focus();
  }

  /**
   * Under the button on a computer (above it when there's no room below), the screen's width less
   * the gutters on a phone; in the page's coordinates, so it scrolls with the page.
   */
  function place() {
    if (!panel || !trigger) return;
    const r = trigger.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    const phone = vw < 760;
    const edge = phone ? 16 : 12;
    const width = phone ? vw - 2 * edge : Math.min(320, vw - 2 * edge);
    panel.style.width = `${width}px`;
    const h = panel.offsetHeight;
    const left = phone ? edge : Math.min(Math.max(edge, r.left), vw - edge - width);
    let top = r.bottom + 8;
    if (!phone && top + h > window.innerHeight - 8 && r.top - 8 - h >= 8) top = r.top - 8 - h;
    panel.style.left = `${Math.round(left + window.scrollX)}px`;
    panel.style.top = `${Math.round(top + window.scrollY)}px`;
  }

  // While it's open: follow the button if the page moves it, close on a tap outside.
  $effect(() => {
    if (!open) return;
    let frame = 0;
    let was = '';
    const follow = () => {
      const r = trigger?.getBoundingClientRect();
      const now = r ? `${Math.round(r.left + window.scrollX)},${Math.round(r.bottom + window.scrollY)},${document.documentElement.clientWidth}` : '';
      if (now !== was) {
        was = now;
        place();
      }
      frame = requestAnimationFrame(follow);
    };
    frame = requestAnimationFrame(follow);
    const outside = (e: PointerEvent) => {
      const path = e.composedPath();
      if (panel && trigger && !path.includes(panel) && !path.includes(trigger)) hide();
    };
    document.addEventListener('pointerdown', outside, true);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('pointerdown', outside, true);
    };
  });

  function keydown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      // Only the panel closes: the tool stays (the shell's Esc goes home).
      e.preventDefault();
      e.stopPropagation();
      hide(true);
      return;
    }
    // Typing in the hex field: the shell's keys (/ for search, Esc) and a tool's (Ctrl+Z) stay out of it.
    const from = e.composedPath()[0];
    if (from instanceof HTMLInputElement || from instanceof HTMLTextAreaElement) e.stopPropagation();
  }

  function focusout(e: FocusEvent) {
    const to = e.relatedTarget;
    if (open && to instanceof Node && box && !box.contains(to)) hide();
  }
</script>

<span class="colour-in" class:bare bind:this={box} onfocusout={focusout}>
  <input
    class="mirror"
    type="color"
    value={hex}
    aria-label={label}
    tabindex="-1"
    aria-hidden="true"
    oninput={(e) => oninput(e.currentTarget.value.toLowerCase())}
    onclick={(e) => {
      // A label around it passes its clicks here: open the panel, not the browser's picker.
      e.preventDefault();
      void show();
    }}
  />
  <button
    bind:this={trigger}
    id={triggerId}
    type="button"
    class="pick"
    class:chosen
    class:open
    aria-label={`${label}: ${hex.toUpperCase()}`}
    aria-haspopup="dialog"
    aria-expanded={open}
    aria-controls={panelId}
    title={label}
    onclick={() => (open ? hide() : void show())}
  >
    <span class="sw" style:background={hex} aria-hidden="true"></span>
    {#if caption}<span class="cap" aria-hidden="true">{caption}</span>{/if}
    {#if !bare}<code aria-hidden="true">{hex.toUpperCase()}</code>{/if}
    <Palette aria-hidden="true" />
  </button>
  <!-- It floats over the page by design, as a fixed bar does: the phone audit leaves it out
       (data-layout-skip); the tests check it stays on the screen. -->
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions, a11y_click_events_have_key_events -->
  <div
    bind:this={panel}
    id={panelId}
    class="panel"
    popover="manual"
    role="dialog"
    aria-labelledby={triggerId}
    tabindex="-1"
    hidden={!open}
    data-layout-skip
    onkeydown={keydown}
    onclick={(e) => {
      // Inside a <label> (Shadows), a click here would otherwise go on to the label's own field.
      e.preventDefault();
    }}
  >
    {#if open}
      <ewo-colour-picker bind:this={picker} {label} value={hex} oninput={(e) => oninput(e.detail.value)}></ewo-colour-picker>
      <div class="done">
        <button type="button" class="btn" onclick={() => hide(true)}>{w('done')}</button>
      </div>
    {/if}
  </div>
</span>

<style>
  .colour-in {
    display: inline-flex;
    min-width: 0;
    max-width: 100%;
    vertical-align: middle;
  }

  /* Out of sight and reach; it only carries the value for the tests (see the top). */
  .mirror {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: 0;
    padding: 0;
    border: 0;
    opacity: 0;
    pointer-events: none;
  }

  .pick {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
    min-height: 44px;
    padding: 4px 12px 4px 4px;
    border: 1.5px solid var(--ink);
    border-radius: 2px;
    background: var(--card);
    color: var(--ink);
    cursor: pointer;
  }

  .bare .pick {
    padding-right: 10px;
  }

  .pick.open {
    background: var(--sunk);
  }

  .pick.chosen {
    outline: 3px solid var(--mark);
    outline-offset: 2px;
  }

  .pick :global(svg) {
    flex: none;
    width: 16px;
    height: 16px;
  }

  .sw {
    flex: none;
    width: 34px;
    height: 34px;
    /* A hairline inside, so white shows on the white card (and black on the dark one). */
    outline: 1px solid var(--rule);
    outline-offset: -1px;
  }

  .cap {
    font-size: 14px;
    font-weight: 600;
    white-space: nowrap;
  }

  code {
    font-family: var(--mono);
    font-size: 13px;
    font-weight: 400;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  /* The panel: in the top layer (a manual popover), placed in the page's coordinates by place(). */
  .panel {
    position: absolute;
    inset: auto;
    box-sizing: border-box;
    width: 320px;
    max-width: none;
    margin: 0;
    padding: 14px;
    border: 1.5px solid var(--ink);
    border-radius: 2px;
    background: var(--bg);
    color: var(--ink);
    overflow: visible;
    --ewo-colour-picker-radius: 2px;
    --ewo-colour-picker-height: 168px;
  }

  .panel:not([hidden]) {
    display: grid;
    gap: 12px;
  }

  .panel:focus-visible {
    outline: none;
  }

  .done {
    display: flex;
    justify-content: flex-end;
  }

  .done .btn {
    min-width: 96px;
    min-height: 44px;
  }

  @media (max-width: 759px) {
    .panel {
      --ewo-colour-picker-height: 190px;
    }

    .done .btn {
      width: 100%;
    }
  }
</style>
