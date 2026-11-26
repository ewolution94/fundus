<!--
  The Video shelf's cut (F-701 Trim, F-703 Video to GIF): a strip of the video's frames, the part
  kept framed in yellow, what goes behind a veil, and an edge at each end. Drag an edge (mouse or
  finger, the pointer captured), click the strip to bring the nearer edge there (a tap on a touch
  screen; a sideways drag moves it too, an upward one still scrolls the page), or focus an edge and
  use the keys: the arrows a tenth of a second, with Shift a frame, Page Up and Down a second, Home
  and End the ends. `onchange` follows every move (with the edge that moved, so the preview can show
  that frame); `oncommit` comes once a drag or a run of keys ends, and that's what the result is
  made for. `lead` is where a fast cut really starts: from there to the start comes along too.
  Wave.svelte (F-601) is the same control for a waveform.
-->
<script lang="ts">
  import { words } from '../../lib/i18n.svelte.ts';
  import { shared } from '../../lib/settings.svelte.ts';
  import { BIG_STEP, STEP, formatTime, frameStep, isTrimmed, setEdge, type Span } from './trim.ts';

  type Edge = 'start' | 'end';

  interface Props {
    /** Small frames, evenly over the video (none: the strip shows a time scale instead). */
    thumbs: HTMLCanvasElement[];
    duration: number;
    span: Span;
    /** Where the preview is, in seconds; null while it's still. */
    at: number | null;
    /** Seconds a frame. */
    frame: number;
    /** The longest part kept. */
    max?: number;
    /** Where a fast cut really starts, when that's before the start. */
    lead?: number | null;
    onchange: (span: Span, edge: Edge) => void;
    oncommit: () => void;
  }

  let { thumbs, duration, span, at, frame, max = Infinity, lead = null, onchange, oncommit }: Props = $props();

  const w = words({
    en: {
      start: 'Start of the part kept',
      end: 'End of the part kept',
      keys: 'Drag an edge, or use the arrow keys: a tenth of a second, with Shift a frame; Page Up and Page Down a second.',
    },
    de: {
      start: 'Anfang des Ausschnitts',
      end: 'Ende des Ausschnitts',
      keys: 'Zieh einen Rand oder nimm die Pfeiltasten: eine Zehntelsekunde, mit Umschalt ein Bild; Bild auf und Bild ab eine Sekunde.',
    },
  });

  const EDGES: Edge[] = ['start', 'end'];
  const limits = $derived({ frame: 0, max });
  const uid = `strip-${Math.random().toString(36).slice(2, 8)}`;

  let track: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let inkProbe: HTMLSpanElement;
  let width = $state(0);
  let height = $state(0);
  // Bumped when the theme changes: the time scale reads its colour from the page.
  let themeTick = $state(0);

  $effect(() => {
    const size = new ResizeObserver(([entry]) => {
      width = entry.contentRect.width;
      height = entry.contentRect.height;
    });
    size.observe(track);
    const bump = () => themeTick++;
    const attrs = new MutationObserver(bump);
    attrs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    const scheme = matchMedia('(prefers-color-scheme: dark)');
    scheme.addEventListener('change', bump);
    return () => {
      size.disconnect();
      attrs.disconnect();
      scheme.removeEventListener('change', bump);
    };
  });

  $effect(() => {
    void themeTick;
    draw(width, height, thumbs);
  });

  /** The frames side by side, each as wide as its shape asks at the strip's height, each showing the
   *  moment under its middle; without frames, a tick every few seconds. */
  function draw(w: number, h: number, list: HTMLCanvasElement[]) {
    if (!w || !h || !canvas) return;
    const dpr = Math.min(3, devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (list.length) {
      const first = list[0];
      const tile = Math.max(8, (first.width / Math.max(1, first.height)) * canvas.height);
      const n = Math.ceil(canvas.width / tile);
      for (let i = 0; i < n; i++) {
        const mid = Math.min(0.999, ((i + 0.5) * tile) / canvas.width);
        const img = list[Math.min(list.length - 1, Math.floor(mid * list.length))];
        ctx.drawImage(img, Math.round(i * tile), 0, Math.ceil(tile), canvas.height);
      }
      return;
    }
    ctx.fillStyle = getComputedStyle(inkProbe).color;
    const every = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800].find((s) => (duration / s) * 14 <= w) ?? 3600;
    for (let t = 0; t <= duration; t += every) {
      const x = Math.round((t / duration) * canvas.width);
      const long = Math.round(t) % (every * 5) === 0;
      ctx.fillRect(Math.min(canvas.width - dpr, x), canvas.height - (long ? 16 : 8) * dpr, dpr, (long ? 16 : 8) * dpr);
    }
  }

  // ── Pointer ───────────────────────────────────────────────────────────────────────────

  /** A drag of an edge, or a touch on the strip that isn't one yet (a tap, or a scroll). */
  let drag: { edge: Edge; id: number } | null = null;
  let pending: { x: number; y: number; id: number } | null = null;

  const timeAt = (clientX: number) => {
    const r = track.getBoundingClientRect();
    return ((clientX - r.left) / Math.max(1, r.width)) * duration;
  };
  const nearest = (t: number): Edge => (Math.abs(t - span.start) <= Math.abs(t - span.end) ? 'start' : 'end');

  function move(edge: Edge, to: number) {
    onchange(setEdge(span, edge, to, duration, limits), edge);
  }

  function begin(e: PointerEvent, edge: Edge, el: Element) {
    el.setPointerCapture(e.pointerId);
    drag = { edge, id: e.pointerId };
    track.querySelector<HTMLElement>(`.edge.${edge}`)?.focus({ preventScroll: true });
  }

  function downOnEdge(e: PointerEvent, edge: Edge) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    begin(e, edge, e.currentTarget as Element);
  }

  function downOnStrip(e: PointerEvent) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.pointerType === 'mouse') {
      e.preventDefault();
      const t = timeAt(e.clientX);
      const edge = nearest(t);
      move(edge, t);
      begin(e, edge, track);
    } else pending = { x: e.clientX, y: e.clientY, id: e.pointerId };
  }

  function moved(e: PointerEvent) {
    if (pending && e.pointerId === pending.id) {
      const dx = Math.abs(e.clientX - pending.x);
      if (dx > 6 && dx > Math.abs(e.clientY - pending.y)) {
        const edge = nearest(timeAt(pending.x));
        pending = null;
        begin(e, edge, track);
      }
    }
    if (!drag || e.pointerId !== drag.id) return;
    move(drag.edge, timeAt(e.clientX));
  }

  function up(e: PointerEvent) {
    if (pending && e.pointerId === pending.id) {
      // A tap: the nearer edge comes to it.
      pending = null;
      const t = timeAt(e.clientX);
      move(nearest(t), t);
      oncommit();
      return;
    }
    if (!drag || e.pointerId !== drag.id) return;
    drag = null;
    try {
      (e.target as Element).releasePointerCapture(e.pointerId);
    } catch {
      // The pointer is gone already (a cancelled touch): nothing to release.
    }
    oncommit();
  }

  function cancel(e: PointerEvent) {
    if (pending && e.pointerId === pending.id) pending = null;
    else if (drag && e.pointerId === drag.id) {
      drag = null;
      oncommit();
    }
  }

  // ── Keys ──────────────────────────────────────────────────────────────────────────────

  let commitTimer: ReturnType<typeof setTimeout> | undefined;

  function key(e: KeyboardEvent, edge: Edge) {
    const now = edge === 'start' ? span.start : span.end;
    let to: number;
    const dir = e.key === 'ArrowLeft' || e.key === 'ArrowDown' || e.key === 'PageDown' ? -1 : 1;
    if (e.key === 'PageUp' || e.key === 'PageDown') to = now + dir * BIG_STEP;
    else if (e.key.startsWith('Arrow')) to = e.shiftKey ? frameStep(now, dir, frame) : now + dir * STEP;
    else if (e.key === 'Home') to = 0;
    else if (e.key === 'End') to = duration;
    else return;
    e.preventDefault();
    // A frame step lands on the frame itself, not on the nearest hundredth.
    const next = setEdge(span, edge, to, duration, e.shiftKey && e.key.startsWith('Arrow') ? { frame, max } : limits);
    onchange(next, edge);
    clearTimeout(commitTimer);
    commitTimer = setTimeout(() => {
      commitTimer = undefined;
      oncommit();
    }, 400);
  }

  function blurred() {
    if (commitTimer === undefined) return;
    clearTimeout(commitTimer);
    commitTimer = undefined;
    oncommit();
  }

  const pct = (t: number) => `${(Math.min(duration, Math.max(0, t)) / Math.max(0.001, duration)) * 100}%`;
  const mark = $derived(shared.decimal);
  const cut = $derived(isTrimmed(span, duration));
  const leading = $derived(lead !== null && lead < span.start - 0.005);
</script>

<div class="strip">
  <!-- The strip follows a pointer captured by it or by an edge; the keys live on the edges. -->
  <div class="track" role="presentation" bind:this={track} onpointerdown={downOnStrip} onpointermove={moved} onpointerup={up} onpointercancel={cancel}>
    <canvas bind:this={canvas} aria-hidden="true"></canvas>
    {#if cut}
      <span class="veil" style:left="0" style:width={pct(span.start)}></span>
      <span class="veil" style:left={pct(span.end)} style:right="0"></span>
    {/if}
    {#if leading}<span class="lead" style:left={pct(lead!)} style:width={pct(span.start - lead!)}></span>{/if}
    <span class="kept" class:cut style:left={pct(span.start)} style:width={pct(span.end - span.start)}></span>
    {#if at !== null}<span class="playhead" style:left={pct(at)}></span>{/if}
    <span id={uid} class="sr">{w('keys')}</span>
    {#each EDGES as edge (edge)}
      {@const value = edge === 'start' ? span.start : span.end}
      <div
        class="edge {edge}"
        role="slider"
        tabindex="0"
        aria-label={w(edge)}
        aria-describedby={uid}
        aria-valuemin={0}
        aria-valuemax={Math.round(duration * 100) / 100}
        aria-valuenow={Math.round(value * 100) / 100}
        aria-valuetext={formatTime(value, mark)}
        style:left={pct(value)}
        onpointerdown={(e) => downOnEdge(e, edge)}
        onkeydown={(e) => key(e, edge)}
        onblur={blurred}
      >
        <span class="tab"></span>
      </div>
    {/each}
    <span class="probe" bind:this={inkProbe} aria-hidden="true"></span>
  </div>
</div>

<style>
  .strip {
    position: relative;
    height: 64px;
    padding: 0 16px;
    border: 1px solid var(--ink);
    background: var(--sunk);
    overflow: clip;
    user-select: none;
    -webkit-user-select: none;
  }

  @media (min-width: 760px) {
    .strip {
      height: 72px;
    }
  }

  .track {
    position: relative;
    height: 100%;
    /* An upward swipe still scrolls the page; a sideways one moves an edge. */
    touch-action: pan-y;
    cursor: pointer;
  }

  canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  /* What's cut off, behind a veil of the page. */
  .veil {
    position: absolute;
    top: 0;
    bottom: 0;
    background: color-mix(in srgb, var(--bg) 74%, transparent);
    pointer-events: none;
  }

  /* What a fast cut takes along before the start: half veiled, its first frame marked. */
  .lead {
    position: absolute;
    top: 0;
    bottom: 0;
    border-left: 2px dashed var(--ink);
    background: repeating-linear-gradient(135deg, color-mix(in srgb, var(--bg) 40%, transparent) 0 4px, transparent 4px 8px);
    pointer-events: none;
  }

  /* The part kept: framed by the highlighter once something is cut off. */
  .kept {
    position: absolute;
    top: 0;
    bottom: 0;
    pointer-events: none;
  }

  .kept.cut {
    border-top: 4px solid var(--mark);
    border-bottom: 4px solid var(--mark);
  }

  .playhead {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 2px;
    margin-left: -1px;
    background: var(--ink);
    outline: 1px solid var(--bg);
    pointer-events: none;
  }

  /* An edge: a line the height of the strip with a tab on its outer side; the area that takes a
     finger reaches 36 px outwards and 8 px in. */
  .edge {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 44px;
    touch-action: none;
    cursor: ew-resize;
    outline: none;
  }

  .edge.start {
    margin-left: -36px;
  }

  .edge.end {
    margin-left: -8px;
  }

  .edge::before {
    content: '';
    position: absolute;
    top: 0;
    bottom: 0;
    width: 2px;
    background: var(--ink);
  }

  .edge.start::before {
    left: 35px;
  }

  .edge.end::before {
    left: 7px;
  }

  .tab {
    position: absolute;
    top: 50%;
    width: 12px;
    height: 32px;
    margin-top: -16px;
    background: var(--ink);
  }

  .edge.start .tab {
    left: 24px;
    border-radius: 2px 0 0 2px;
  }

  .edge.end .tab {
    left: 8px;
    border-radius: 0 2px 2px 0;
  }

  .edge:focus-visible .tab {
    outline: 2px solid var(--ink);
    outline-offset: 2px;
  }

  .probe {
    position: absolute;
    width: 0;
    height: 0;
    overflow: hidden;
    color: var(--ink-2);
  }
</style>
