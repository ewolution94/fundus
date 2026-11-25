<!--
  A lane's big piano roll: the keys (or the drum sounds) at the left, the bars numbered along the
  top, zoomed and scrolled sideways. Only the window in view is drawn, so a long song at 8× costs
  no more than a short one. A tap on it sets where Play starts; while playing, it follows.
-->
<script lang="ts">
  import { paintBig, bigRows, bigRowH, bigGutter, longestOf, RULER, type Colors, type Roll } from './paint.ts';
  import type { MiddleC } from './midi.ts';

  interface Props {
    roll: Roll;
    end: number;
    bars: number[];
    colors: Colors | null;
    dim: boolean;
    at: number | null;
    zoom: number;
    middleC: MiddleC;
    label: string;
    onseek: (tick: number) => void;
  }

  let { roll, end, bars, colors, dim, at, zoom, middleC, label, onseek }: Props = $props();

  let scroller: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let width = $state(0);
  let scroll = $state(0);

  const gutter = $derived(bigGutter(roll, width));
  const rowH = $derived(bigRowH(roll));
  const height = $derived(RULER + bigRows(roll).keys.length * rowH);
  const full = $derived(Math.max(1, (width - gutter) * zoom));
  const longest = $derived(longestOf(roll.notes));

  $effect(() => {
    const size = new ResizeObserver(([entry]) => (width = Math.round(entry.contentRect.width)));
    size.observe(scroller);
    return () => size.disconnect();
  });

  // A new zoom keeps the same moment at the window's left edge.
  let lastZoom = 1;
  $effect(() => {
    const z = zoom;
    if (!scroller || z === lastZoom) return;
    const ratio = z / lastZoom;
    lastZoom = z;
    requestAnimationFrame(() => {
      scroller.scrollLeft = scroller.scrollLeft * ratio;
      scroll = scroller.scrollLeft;
    });
  });

  // While playing, the window follows the playhead.
  $effect(() => {
    if (at === null || !scroller || zoom === 1) return;
    const px = (at / Math.max(1, end)) * full;
    const view = width - gutter;
    if (px < scroller.scrollLeft || px > scroller.scrollLeft + view * 0.88) {
      scroller.scrollLeft = Math.max(0, px - view * 0.12);
      scroll = scroller.scrollLeft;
    }
  });

  $effect(() => {
    if (!width || !colors || !canvas) return;
    const dpr = Math.min(3, devicePixelRatio || 1);
    const w = Math.round(width * dpr);
    const h = Math.round(height * dpr);
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintBig(ctx, { w: width, full, scroll, rowH, gutter, ruler: RULER }, height, roll, end, bars, colors, dim, at, middleC, longest);
  });

  function seek(e: MouseEvent) {
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left - gutter;
    if (x < 0) return;
    onseek(Math.max(0, Math.min(end, ((x + scroll) / full) * end)));
  }
</script>

<div class="scroller" bind:this={scroller} role="group" aria-label={label} onscroll={() => (scroll = scroller.scrollLeft)}>
  <div class="inner" style:width="{gutter + full}px" style:height="{height}px">
    <!-- A tap sets where Play starts; the ruler over the lanes does the same from the keyboard. -->
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <canvas bind:this={canvas} aria-hidden="true" style:width="{width}px" style:height="{height}px" onclick={seek}></canvas>
  </div>
</div>

<style>
  .scroller {
    overflow-x: auto;
    overflow-y: hidden;
    border: 1px solid var(--ink);
    background: var(--bg);
    overscroll-behavior-x: contain;
  }

  .inner {
    position: relative;
  }

  canvas {
    position: sticky;
    left: 0;
    display: block;
    cursor: crosshair;
  }
</style>
