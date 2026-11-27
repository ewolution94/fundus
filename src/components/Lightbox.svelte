<!--
  The lightbox (src/lib/lightbox.svelte.ts): a preview over the whole screen on a dark ground, fitted
  by default; "100 %" shows its real pixels and scrolls (a double click or double tap does the same).
  A set steps with the arrows, the arrow keys or a swipe. Transparent parts show a checkerboard. Close
  is a big button at the top right; Esc and a tap beside the picture close too. Focus goes back to
  the button that opened it.
-->
<script lang="ts">
  import { X, ChevronLeft, ChevronRight } from '@lucide/svelte';
  import { lightbox, close, step } from '../lib/lightbox.svelte.ts';
  import { t } from '../lib/i18n.svelte.ts';
  import { lockScroll } from '../../vendor/ewo/elements/scroll-lock.js';

  let dialog = $state<HTMLDialogElement>();
  let actual = $state(false);
  let size = $state<{ w: number; h: number } | null>(null);
  let stageW = $state(0);
  let stageH = $state(0);
  /** Fitted: as large as the screen allows, small pictures scaled up too (pixel-sharp below 3×'s
   *  worth of detail, so an icon's pixels show). */
  const fitted = $derived.by(() => {
    if (!size || !stageW || !stageH) return null;
    const scale = Math.min((stageW - 16) / size.w, (stageH - 16) / size.h);
    return { w: Math.max(1, Math.round(size.w * scale)), h: Math.max(1, Math.round(size.h * scale)), sharp: scale >= 2 };
  });
  const item = $derived(lightbox.items[lightbox.index]);
  const many = $derived(lightbox.items.length > 1);

  $effect(() => {
    if (!dialog || !lightbox.open) return;
    const opener = document.activeElement as HTMLElement | null;
    dialog.showModal();
    const unlock = lockScroll();
    return () => {
      unlock();
      if (dialog?.open) dialog.close();
      opener?.focus?.();
    };
  });

  // A new picture starts fitted.
  $effect(() => {
    void item?.url;
    actual = false;
    size = null;
  });

  function keys(e: KeyboardEvent) {
    if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === 'ArrowRight') step(1);
    else return;
    e.preventDefault();
  }

  // A swipe sideways on a fitted picture steps through a set.
  let from: { x: number; y: number } | null = null;
  function down(e: PointerEvent) {
    from = e.pointerType === 'touch' && !actual ? { x: e.clientX, y: e.clientY } : null;
  }
  function up(e: PointerEvent) {
    if (!from || !many) return;
    const dx = e.clientX - from.x;
    const dy = e.clientY - from.y;
    from = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
  }
</script>

<dialog
  class="lightbox"
  bind:this={dialog}
  aria-label={item?.label || t('lightbox.title')}
  oncancel={(e) => {
    e.preventDefault();
    close();
  }}
  onkeydown={keys}
>
  {#if lightbox.open && item}
    <div class="bar">
      <span class="what">
        {#if many}<b>{t('lightbox.of', { i: lightbox.index + 1, n: lightbox.items.length })}</b>{/if}
        {item.label}{#if size}<span class="px">{size.w} × {size.h}</span>{/if}
      </span>
      <button type="button" class="btn zoom" aria-pressed={actual} onclick={() => (actual = !actual)}>{actual ? t('lightbox.fit') : '100 %'}</button>
      <button type="button" class="btn close" onclick={close} aria-label={t('lightbox.close')}><X aria-hidden="true" /></button>
    </div>
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div class="stage" class:actual bind:clientWidth={stageW} bind:clientHeight={stageH} onclick={(e) => e.target === e.currentTarget && close()} onpointerdown={down} onpointerup={up}>
      {#if item.url}
        <img
          src={item.url}
          alt={item.label}
          draggable="false"
          class:sharp={!actual && fitted?.sharp}
          style:width={!actual && fitted ? `${fitted.w}px` : null}
          style:height={!actual && fitted ? `${fitted.h}px` : null}
          ondblclick={() => (actual = !actual)}
          onload={(e) => {
            const img = e.currentTarget as HTMLImageElement;
            size = { w: img.naturalWidth, h: img.naturalHeight };
          }}
        />
      {:else}
        <p class="wait" aria-live="polite">{item.failed ? t('lightbox.failed') : t('lightbox.drawing')}</p>
      {/if}
    </div>
    {#if many}
      <button type="button" class="btn nav prev" onclick={() => step(-1)} aria-label={t('lightbox.prev')}><ChevronLeft aria-hidden="true" /></button>
      <button type="button" class="btn nav next" onclick={() => step(1)} aria-label={t('lightbox.next')}><ChevronRight aria-hidden="true" /></button>
    {/if}
  {/if}
</dialog>

<style>
  .lightbox {
    position: fixed;
    inset: 0;
    width: 100%;
    height: 100%;
    max-width: none;
    max-height: none;
    margin: 0;
    padding: 0;
    border: 0;
    background: #111;
    color: #f2f2ef;
    overflow: hidden;
  }

  .lightbox[open] {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    animation: fade 140ms ease-out backwards;
  }

  .lightbox::backdrop {
    background: #111;
  }

  .bar {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: calc(8px + env(safe-area-inset-top, 0px)) max(12px, env(safe-area-inset-right, 0px)) 8px max(12px, env(safe-area-inset-left, 0px));
    min-width: 0;
  }

  .what {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 4px 10px;
    align-items: baseline;
    font-size: 14px;
    overflow-wrap: anywhere;
  }

  .px {
    font-family: var(--mono);
    font-size: 12px;
    color: #a8a8a2;
  }

  .lightbox .btn {
    min-height: 44px;
    min-width: 44px;
    border-color: #f2f2ef;
    background: #111;
    color: #f2f2ef;
  }

  .lightbox .btn[aria-pressed='true'] {
    background: #f2f2ef;
    color: #111;
  }

  .close :global(svg),
  .nav :global(svg) {
    width: 22px;
    height: 22px;
  }

  .stage {
    display: grid;
    place-items: center;
    overflow: hidden;
    padding: 8px 8px calc(8px + env(safe-area-inset-bottom, 0px));
    min-height: 0;
  }

  .stage.actual {
    overflow: auto;
    place-items: start;
    overscroll-behavior: contain;
  }

  img {
    max-width: 100%;
    max-height: 100%;
    cursor: zoom-in;
    /* Transparent parts on a checkerboard. */
    background: repeating-conic-gradient(#d8d8d4 0 25%, #f4f4f1 0 50%) 0 0 / 16px 16px;
    user-select: none;
  }

  .wait {
    color: #a8a8a2;
    font-size: 14px;
  }

  img.sharp {
    image-rendering: pixelated;
  }

  .actual img {
    max-width: none;
    max-height: none;
    margin: auto;
    cursor: zoom-out;
  }

  .nav {
    position: absolute;
    top: 50%;
    translate: 0 -50%;
    opacity: 0.85;
  }

  .prev {
    left: max(8px, env(safe-area-inset-left, 0px));
  }

  .next {
    right: max(8px, env(safe-area-inset-right, 0px));
  }

  @keyframes fade {
    from {
      opacity: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .lightbox[open] {
      animation: none;
    }
  }
</style>
