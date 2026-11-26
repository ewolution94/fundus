<!--
  The Touch check: a grid over the whole screen whose cells fill in as a finger (or a pressed mouse)
  passes, every finger at once, with the most touches seen together. A cell that won't fill under a
  finger is a dead spot. Done or Escape closes it and gives the result to the checklist.
-->
<script lang="ts">
  import { flushSync } from 'svelte';
  import { words } from '../../lib/i18n.svelte.ts';
  import Stage from './Stage.svelte';
  import { gridFor, cellsAlong, coverage, type Grid } from './devicetest.ts';

  interface Props {
    /** What the grid found, for the summary. */
    onresult: (detail: string) => void;
  }

  let { onresult }: Props = $props();

  const w = words({
    en: {
      start: 'Start the touch grid',
      again: 'Start it again',
      how: 'Slide a finger over every cell until the whole screen is filled, then put down as many fingers as you can at once. A cell that won’t fill is a dead spot.',
      stage: 'Touch test',
      done: 'Done',
      filled: '{p} % filled',
      fingers: 'up to {n} at once',
      result: '{p} % of the grid, up to {n} at once',
      noTouch: 'This screen reports no touch points: a mouse fills the grid too, pressed down.',
    },
    de: {
      start: 'Touch-Raster starten',
      again: 'Noch mal starten',
      how: 'Fahr mit einem Finger über jedes Feld, bis der ganze Bildschirm gefüllt ist, dann leg so viele Finger auf einmal auf, wie du kannst. Ein Feld, das sich nicht füllt, ist eine tote Stelle.',
      stage: 'Touch-Test',
      done: 'Fertig',
      filled: '{p} % gefüllt',
      fingers: 'bis zu {n} auf einmal',
      result: '{p} % des Rasters, bis zu {n} auf einmal',
      noTouch: 'Dieser Bildschirm meldet keine Touch-Punkte: eine gedrückte Maus füllt das Raster auch.',
    },
  });

  let open = $state(false);
  let percent = $state(0);
  let most = $state(0);
  let lifted = $state(true);
  let last = $state('');
  let canvas = $state<HTMLCanvasElement>();
  let button = $state<HTMLButtonElement>();

  let grid: Grid = gridFor(1, 1);
  let filled = new Uint8Array(1);
  let count = 0;
  const pointers = new Map<number, { x: number; y: number }>();
  let ink = '#000';
  let rule = '#ccc';
  let ground = '#fff';
  let ratio = 1;
  let liftTimer: ReturnType<typeof setTimeout> | undefined;

  const touchPoints = typeof navigator === 'undefined' ? 0 : navigator.maxTouchPoints || 0;

  /** A colour token as the canvas needs it: a probe beside the canvas wears the token, and its
   *  computed colour is the light or dark side, resolved (learnings/css-and-layout.md). */
  function resolve(name: string, fallback: string): string {
    const host = canvas?.parentElement;
    if (!host) return fallback;
    const probe = document.createElement('i');
    probe.style.color = `var(${name})`;
    host.append(probe);
    const colour = getComputedStyle(probe).color;
    probe.remove();
    return colour || fallback;
  }

  function setUp() {
    if (!canvas) return;
    const width = innerWidth;
    const height = innerHeight;
    ratio = Math.min(3, devicePixelRatio || 1);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const next = gridFor(width, height);
    // A small change (a toolbar that comes and goes) keeps what's filled; a new grid starts again.
    if (next.cols !== grid.cols || next.rows !== grid.rows) {
      filled = new Uint8Array(next.cols * next.rows);
      count = 0;
      percent = 0;
    }
    grid = next;
    ink = resolve('--ink', '#121212');
    rule = resolve('--rule', '#d4d4ce');
    ground = resolve('--bg', '#f5f5f2');
    paint();
  }

  function paint() {
    const ctx = canvas?.getContext('2d');
    if (!ctx || !canvas) return;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = ink;
    for (let i = 0; i < filled.length; i++) if (filled[i]) fillCell(ctx, i);
    ctx.strokeStyle = rule;
    ctx.lineWidth = 1 / ratio;
    ctx.beginPath();
    for (let c = 1; c < grid.cols; c++) {
      ctx.moveTo(c * grid.cw, 0);
      ctx.lineTo(c * grid.cw, grid.rows * grid.ch);
    }
    for (let r = 1; r < grid.rows; r++) {
      ctx.moveTo(0, r * grid.ch);
      ctx.lineTo(grid.cols * grid.cw, r * grid.ch);
    }
    ctx.stroke();
  }

  function fillCell(ctx: CanvasRenderingContext2D, i: number) {
    const c = i % grid.cols;
    const r = Math.floor(i / grid.cols);
    ctx.fillRect(c * grid.cw, r * grid.ch, grid.cw, grid.ch);
  }

  function mark(cells: number[]) {
    const ctx = canvas?.getContext('2d');
    let fresh = false;
    for (const i of cells) {
      if (filled[i]) continue;
      filled[i] = 1;
      count++;
      fresh = true;
      if (ctx) {
        ctx.fillStyle = ink;
        fillCell(ctx, i);
      }
    }
    if (fresh) percent = coverage(count, filled.length);
  }

  function down(e: PointerEvent) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    try {
      canvas?.setPointerCapture(e.pointerId);
    } catch {}
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    most = Math.max(most, pointers.size);
    lifted = false;
    clearTimeout(liftTimer);
    mark(cellsAlong(grid, e.clientX, e.clientY, e.clientX, e.clientY));
  }

  function move(e: PointerEvent) {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    // Every point the browser gathered since the last event, so a quick stroke leaves no gaps.
    const list = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
    let from = p;
    for (const c of list.length ? list : [e]) {
      mark(cellsAlong(grid, from.x, from.y, c.clientX, c.clientY));
      from = { x: c.clientX, y: c.clientY };
    }
    pointers.set(e.pointerId, from);
  }

  function lift(e: PointerEvent) {
    pointers.delete(e.pointerId);
    if (!pointers.size) {
      clearTimeout(liftTimer);
      liftTimer = setTimeout(() => (lifted = true), 600);
    }
  }

  function start() {
    // A fresh grid each time.
    grid = gridFor(1, 1);
    most = 0;
    pointers.clear();
    lifted = true;
    open = true;
    flushSync();
    setUp();
  }

  function close() {
    if (!open) return;
    open = false;
    pointers.clear();
    clearTimeout(liftTimer);
    last = w('result', { p: percent, n: most });
    onresult(last);
    queueMicrotask(() => button?.focus({ preventScroll: true }));
  }

  $effect(() => {
    if (!open) return;
    const again = () => setUp();
    addEventListener('resize', again);
    return () => removeEventListener('resize', again);
  });

  $effect(() => () => clearTimeout(liftTimer));
</script>

<p class="note">{w('how')}</p>
{#if !touchPoints}<p class="note">{w('noTouch')}</p>{/if}
<button type="button" class="btn ink" bind:this={button} onclick={start}>{last ? w('again') : w('start')}</button>
{#if last}<p class="note" role="status" data-touch-result>{last}</p>{/if}

{#if open}
  <Stage label={w('stage')} onclose={close}>
    <canvas class="grid" bind:this={canvas} onpointerdown={down} onpointermove={move} onpointerup={lift} onpointercancel={lift}></canvas>
    <div class="tally" class:hide={!lifted}>
      <span class="m" data-percent={percent} data-most={most}>{w('filled', { p: percent })} · {w('fingers', { n: most })}</span>
      <button type="button" class="btn small ink" onclick={close}>{w('done')}</button>
    </div>
  </Stage>
{/if}

<style>
  .grid {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    touch-action: none;
  }

  .tally {
    position: absolute;
    top: calc(env(safe-area-inset-top) + 12px);
    left: 50%;
    translate: -50% 0;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 6px 6px 6px 12px;
    background: var(--card);
    color: var(--ink);
    border: 1px solid var(--ink);
    border-radius: 2px;
    white-space: nowrap;
    transition: opacity 0.25s ease;
  }

  .tally.hide {
    opacity: 0;
    pointer-events: none;
  }

  .tally .m {
    font-size: 12px;
  }

  .tally .btn {
    min-height: 40px;
  }

  @media (prefers-reduced-motion: reduce) {
    .tally {
      transition: none;
    }
  }
</style>
