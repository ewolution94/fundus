<!--
  A check that covers the whole screen (the colour fields, the touch grid): in full screen where the
  browser has it for a page, else over the window. It takes the keys from the page while it's open
  (Escape closes it, not the tool), keeps the page behind from scrolling and the finger from pulling
  it, and closes when full screen ends by the browser's own means. Mounted from a tap, inside
  flushSync, so full screen is asked for straight from it.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { canFullscreen, enterFullscreen, exitFullscreen, onFullscreenChange } from '../../lib/awake.svelte.ts';
  import { lockScroll } from '../../../vendor/ewo/elements/scroll-lock.js';
  import { cycleTab } from '../../lib/cycle.ts';

  interface Props {
    label: string;
    onclose: () => void;
    /** Keys other than Escape and Tab, for the check itself. */
    onkey?: (e: KeyboardEvent) => void;
    children: Snippet;
  }

  let { label, onclose, onkey, children }: Props = $props();
  let el = $state<HTMLDivElement>();

  $effect(() => {
    const root = el;
    if (!root) return;
    const unlock = lockScroll();
    let full = false;
    if (canFullscreen())
      void enterFullscreen(root).then((ok) => {
        full = ok;
      });
    root.focus({ preventScroll: true });

    const key = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === 'Escape') {
        e.preventDefault();
        onclose();
        return;
      }
      if (e.key === 'Tab') {
        cycleTab(e, root);
        return;
      }
      onkey?.(e);
    };
    // On the iPhone the page bounces under a finger that nothing claims.
    const hold = (e: TouchEvent) => e.preventDefault();
    addEventListener('keydown', key, true);
    root.addEventListener('touchmove', hold, { passive: false });
    const offFs = onFullscreenChange((on) => {
      if (!on && full) onclose();
    });
    return () => {
      removeEventListener('keydown', key, true);
      root.removeEventListener('touchmove', hold);
      offFs();
      unlock();
      void exitFullscreen();
    };
  });
</script>

<div class="cover" role="dialog" aria-modal="true" aria-label={label} tabindex="-1" bind:this={el}>
  {@render children()}
</div>

<style>
  .cover {
    position: fixed;
    inset: 0;
    z-index: 100;
    overflow: hidden;
    overscroll-behavior: none;
    touch-action: none;
    outline: none;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
    -webkit-tap-highlight-color: transparent;
    background: #000;
  }
</style>
