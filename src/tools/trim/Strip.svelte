<!--
  The Video shelf's strip (F-201 Trim, F-203 Video to GIF): the video's frames side by side under a
  lane with a time scale, the part kept framed in yellow between two edges, what goes behind a veil,
  and the playhead, a line across both with a grip in the lane.

  A tap or a drag anywhere that isn't an edge moves the playhead there (the preview shows that frame);
  dragging an edge moves that edge. A mouse drags at once; a finger drags the edges and the grip at
  once, and anywhere else once it moves sideways, so an upward swipe still scrolls the page. With the
  focus on an edge or the playhead, the arrows move it a frame, with Shift (or Page Up and Down) a
  second, Home and End to the ends.

  `onedge` follows every move of an edge, `oncommit` comes once that move ends (the result is made
  for it); `onseek` follows the playhead, with `done` once a drag ends (the preview then shows the
  very frame). Wave.svelte (F-301) is the same control for a waveform.

  F-204 Slow motion uses it too: with `edges` off there's only the playhead (the whole video runs
  slower), and `names` calls the edges what they are there.
-->
<script lang="ts">
  import { words } from '../../lib/i18n.svelte.ts';
  import { shared } from '../../lib/settings.svelte.ts';
  import { BIG_STEP, formatTime, frameStep, headAt, isTrimmed, lastFrame, setEdge, type Span } from './trim.ts';

  type Edge = 'start' | 'end';

  interface Props {
    /** Small frames, evenly over the video (none: the lane's time scale alone). */
    thumbs: HTMLCanvasElement[];
    duration: number;
    span: Span;
    /** The playhead: the start of the frame the preview shows. */
    head: number;
    /** Seconds a frame. */
    frame: number;
    /** The longest part kept. */
    max?: number;
    /** The two edges; without them only the playhead moves. */
    edges?: boolean;
    /** What the edges are called, where they don't cut. */
    names?: { start: string; end: string };
    onedge: (span: Span, edge: Edge) => void;
    oncommit: () => void;
    onseek: (t: number, done: boolean) => void;
  }

  let { thumbs, duration, span, head, frame, max = Infinity, edges = true, names, onedge, oncommit, onseek }: Props = $props();

  const w = words({
    en: {
      start: 'Start of the part kept',
      end: 'End of the part kept',
      head: 'Playhead',
      keys: 'Tap or drag the strip to move the playhead, drag an edge to move it. With the focus on an edge or the playhead, the arrow keys move it a frame, with Shift a second.',
      headKeys: 'Tap or drag the strip to move the playhead. With the focus on it, the arrow keys move it a frame, with Shift a second.',
    },
    de: {
      start: 'Anfang des Ausschnitts',
      end: 'Ende des Ausschnitts',
      head: 'Abspielposition',
      keys: 'Tipp oder zieh auf dem Streifen, um die Abspielposition zu setzen, zieh einen Rand, um ihn zu verschieben. Mit dem Fokus auf einem Rand oder der Abspielposition bewegen ihn die Pfeiltasten um ein Bild, mit Umschalt um eine Sekunde.',
      headKeys: 'Tipp oder zieh auf dem Streifen, um die Abspielposition zu setzen. Mit dem Fokus darauf bewegen die Pfeiltasten sie um ein Bild, mit Umschalt um eine Sekunde.',
    },
  });

  const EDGES: Edge[] = ['start', 'end'];
  const limits = $derived({ frame, max });
  const uid = `strip-${Math.random().toString(36).slice(2, 8)}`;

  let track: HTMLDivElement;
  let film: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let scale: HTMLCanvasElement;
  let inkProbe: HTMLSpanElement;
  let width = $state(0);
  let height = $state(0);
  let laneHeight = $state(0);
  // Bumped when the theme changes: the time scale reads its colour from the page.
  let themeTick = $state(0);

  $effect(() => {
    const size = new ResizeObserver(() => {
      width = film.clientWidth;
      height = film.clientHeight;
      laneHeight = scale.clientHeight;
    });
    size.observe(film);
    size.observe(scale);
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
    draw(width, height, thumbs);
  });

  $effect(() => {
    void themeTick;
    ticks(width, laneHeight, duration);
  });

  const ratio = () => Math.min(3, devicePixelRatio || 1);
  /** The time scale's steps: a tick, and the longer tick, in seconds. */
  const STEPS = [[0.5, 1], [1, 5], [2, 10], [5, 30], [10, 60], [15, 60], [30, 300], [60, 300], [120, 600], [300, 1800], [600, 3600], [1800, 3600]] as const;

  /** The frames side by side, each as wide as its shape asks at the strip's height, each showing the
   *  moment under its middle. */
  function draw(w: number, h: number, list: HTMLCanvasElement[]) {
    if (!w || !h || !canvas) return;
    const dpr = ratio();
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!list.length) return;
    const first = list[0];
    const tile = Math.max(8, (first.width / Math.max(1, first.height)) * canvas.height);
    const n = Math.ceil(canvas.width / tile);
    for (let i = 0; i < n; i++) {
      const mid = Math.min(0.999, ((i + 0.5) * tile) / canvas.width);
      const img = list[Math.min(list.length - 1, Math.floor(mid * list.length))];
      ctx.drawImage(img, Math.round(i * tile), 0, Math.ceil(tile), canvas.height);
    }
  }

  /** The time scale in the lane: a tick every few seconds, a longer one every fifth. */
  function ticks(w: number, h: number, length: number) {
    if (!w || !h || !scale || !length) return;
    const dpr = ratio();
    scale.width = Math.round(w * dpr);
    scale.height = Math.round(h * dpr);
    const ctx = scale.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, scale.width, scale.height);
    ctx.fillStyle = getComputedStyle(inkProbe).color;
    // A tick at least 12 px from the next; the longer ones on round times.
    const [every, major] = STEPS.find(([s]) => (length / s) * 12 <= w) ?? [3600, 36000];
    for (let i = 0; i * every <= length + 1e-6; i++) {
      const t = i * every;
      const x = Math.round((t / length) * scale.width);
      const long = Math.abs(t / major - Math.round(t / major)) < 1e-6;
      const tall = (long ? 9 : 5) * dpr;
      ctx.fillRect(Math.min(scale.width - dpr, x), scale.height - tall, dpr, tall);
    }
  }

  // ── Pointer ───────────────────────────────────────────────────────────────────────────

  /** What a pointer holds: an edge, the playhead, or a touch on the strip that isn't a drag yet (a
   *  tap, or the start of a scroll). `offset` keeps the grab where it was taken. */
  type Grab = { kind: 'edge'; edge: Edge; id: number; offset: number } | { kind: 'head'; id: number; offset: number; at: number } | { kind: 'pending'; id: number; x: number; y: number };
  let grab: Grab | null = null;

  const timeAt = (clientX: number) => {
    const r = film.getBoundingClientRect();
    return ((clientX - r.left) / Math.max(1, r.width)) * duration;
  };

  function capture(el: Element, id: number) {
    try {
      el.setPointerCapture(id);
    } catch {
      // A pointer the page didn't see go down (a synthetic one): it still moves the strip.
    }
  }

  function release(el: EventTarget | null, id: number) {
    try {
      if (el instanceof Element && el.hasPointerCapture(id)) el.releasePointerCapture(id);
    } catch {
      // Gone already (a cancelled touch): nothing to release.
    }
  }

  const primary = (e: PointerEvent) => !(e.pointerType === 'mouse' && e.button !== 0);

  function seekTo(t: number, done: boolean) {
    const next = headAt(t, duration, frame);
    if (grab?.kind === 'head') grab.at = next;
    onseek(next, done);
  }

  function downOnEdge(e: PointerEvent, edge: Edge) {
    if (!primary(e)) return;
    e.preventDefault();
    e.stopPropagation();
    const now = edge === 'start' ? span.start : span.end;
    grab = { kind: 'edge', edge, id: e.pointerId, offset: now - timeAt(e.clientX) };
    capture(e.currentTarget as Element, e.pointerId);
    (e.currentTarget as HTMLElement).focus({ preventScroll: true });
    // Shows that edge's frame at once.
    onedge({ ...span }, edge);
  }

  function downOnHead(e: PointerEvent) {
    if (!primary(e)) return;
    e.preventDefault();
    e.stopPropagation();
    grab = { kind: 'head', id: e.pointerId, offset: head - timeAt(e.clientX), at: head };
    capture(e.currentTarget as Element, e.pointerId);
    (e.currentTarget as HTMLElement).focus({ preventScroll: true });
  }

  function downOnTrack(e: PointerEvent) {
    if (!primary(e)) return;
    // A time being typed is taken as it stands, and I, O and the arrows are the strip's again.
    const typing = document.activeElement;
    if (typing instanceof HTMLInputElement || typing instanceof HTMLTextAreaElement) typing.blur();
    if (e.pointerType === 'mouse') {
      e.preventDefault();
      grab = { kind: 'head', id: e.pointerId, offset: 0, at: head };
      capture(track, e.pointerId);
      seekTo(timeAt(e.clientX), false);
    } else grab = { kind: 'pending', id: e.pointerId, x: e.clientX, y: e.clientY };
  }

  function moved(e: PointerEvent) {
    if (!grab || e.pointerId !== grab.id) return;
    if (grab.kind === 'pending') {
      const dx = Math.abs(e.clientX - grab.x);
      if (dx > 6 && dx > Math.abs(e.clientY - grab.y)) {
        // A sideways drag: the playhead follows the finger from here.
        grab = { kind: 'head', id: e.pointerId, offset: 0, at: head };
        capture(track, e.pointerId);
        seekTo(timeAt(e.clientX), false);
      }
      return;
    }
    if (grab.kind === 'edge') onedge(setEdge(span, grab.edge, timeAt(e.clientX) + grab.offset, duration, limits), grab.edge);
    else seekTo(timeAt(e.clientX) + grab.offset, false);
  }

  function up(e: PointerEvent) {
    if (!grab || e.pointerId !== grab.id) return;
    const held = grab;
    grab = null;
    release(e.target, e.pointerId);
    if (held.kind === 'pending') seekTo(timeAt(e.clientX), true);
    else if (held.kind === 'edge') oncommit();
    else onseek(held.at, true);
  }

  function cancel(e: PointerEvent) {
    if (!grab || e.pointerId !== grab.id) return;
    const held = grab;
    grab = null;
    // A scroll took the touch over: nothing moved. A drag ends where it was.
    if (held.kind === 'edge') oncommit();
    else if (held.kind === 'head') onseek(held.at, true);
  }

  // ── Keys ──────────────────────────────────────────────────────────────────────────────

  let commitTimer: ReturnType<typeof setTimeout> | undefined;

  /** Where a key takes `now`: a frame either way, a second with Shift or Page Up and Down, the ends. */
  function keyTo(e: KeyboardEvent, now: number, end: number): number | null {
    const dir = e.key === 'ArrowLeft' || e.key === 'ArrowDown' || e.key === 'PageDown' ? -1 : 1;
    if (e.key === 'PageUp' || e.key === 'PageDown') return now + dir * BIG_STEP;
    if (e.key.startsWith('Arrow')) return e.shiftKey ? now + dir * BIG_STEP : frameStep(now, dir, frame);
    if (e.key === 'Home') return 0;
    if (e.key === 'End') return end;
    return null;
  }

  function edgeKey(e: KeyboardEvent, edge: Edge) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const to = keyTo(e, edge === 'start' ? span.start : span.end, duration);
    if (to === null) return;
    e.preventDefault();
    onedge(setEdge(span, edge, to, duration, limits), edge);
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

  function headKey(e: KeyboardEvent) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const to = keyTo(e, head, lastFrame(duration, frame));
    if (to === null) return;
    e.preventDefault();
    seekTo(to, true);
  }

  const pct = (t: number) => `${(Math.min(duration, Math.max(0, t)) / Math.max(0.001, duration)) * 100}%`;
  const mark = $derived(shared.decimal);
  const cut = $derived(edges && isTrimmed(span, duration));
</script>

<div class="strip">
  <!-- The strip follows a pointer captured by it, an edge or the grip; the keys live on those. -->
  <div class="track" role="presentation" bind:this={track} onpointerdown={downOnTrack} onpointermove={moved} onpointerup={up} onpointercancel={cancel}>
    <canvas class="scale" bind:this={scale} aria-hidden="true"></canvas>
    <div class="film" bind:this={film}>
      <canvas bind:this={canvas} aria-hidden="true"></canvas>
      {#if cut}
        <span class="veil" style:left="0" style:width={pct(span.start)}></span>
        <span class="veil" style:left={pct(span.end)} style:right="0"></span>
      {/if}
      <span class="kept" class:cut style:left={pct(span.start)} style:width={pct(span.end - span.start)}></span>
    </div>
    <span id={uid} class="sr">{w(edges ? 'keys' : 'headKeys')}</span>
    {#each edges ? EDGES : [] as edge (edge)}
      {@const value = edge === 'start' ? span.start : span.end}
      <div
        class="edge {edge}"
        role="slider"
        tabindex="0"
        aria-label={names?.[edge] ?? w(edge)}
        aria-describedby={uid}
        aria-valuemin={0}
        aria-valuemax={Math.round(duration * 100) / 100}
        aria-valuenow={Math.round(value * 100) / 100}
        aria-valuetext={formatTime(value, mark)}
        style:left={pct(value)}
        onpointerdown={(e) => downOnEdge(e, edge)}
        onkeydown={(e) => edgeKey(e, edge)}
        onblur={blurred}
      >
        <span class="tab"></span>
      </div>
    {/each}
    <div class="head" style:left={pct(head)}>
      <span class="line"></span>
      <div
        class="grip"
        role="slider"
        tabindex="0"
        aria-label={w('head')}
        aria-describedby={uid}
        aria-valuemin={0}
        aria-valuemax={Math.round(duration * 100) / 100}
        aria-valuenow={Math.round(head * 100) / 100}
        aria-valuetext={formatTime(head, mark)}
        onpointerdown={downOnHead}
        onkeydown={headKey}
      >
        <span class="flag"></span>
      </div>
    </div>
    <span class="probe" bind:this={inkProbe} aria-hidden="true"></span>
  </div>
</div>

<style>
  .strip {
    --lane: 28px;
    --film: 56px;
    position: relative;
    height: calc(var(--lane) + var(--film));
    padding: 0 22px;
    border: 1px solid var(--ink);
    background: var(--sunk);
    overflow: clip;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
  }

  @media (min-width: 760px) {
    .strip {
      --film: 64px;
    }
  }

  .track {
    position: relative;
    height: 100%;
    /* An upward swipe still scrolls the page; a sideways one moves the playhead. */
    touch-action: pan-y;
    cursor: pointer;
  }

  /* The lane with the time scale and the grip, ruled off from the frames. */
  .scale {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: var(--lane);
    border-bottom: 1px solid var(--ink);
  }

  .film {
    position: absolute;
    top: var(--lane);
    left: 0;
    right: 0;
    bottom: 0;
  }

  .film canvas {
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

  /* An edge: a line the height of the frames with a tab on its outer side; what takes a finger is
     44 px wide, 36 px outwards and 8 px in. */
  .edge {
    position: absolute;
    top: var(--lane);
    bottom: 0;
    z-index: 2;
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
    height: 28px;
    margin-top: -14px;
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

  /* The playhead: a line across the lane and the frames, a grip in the lane. The grip takes a
     finger 44 px wide and 44 px high, from the top of the lane into the frames' top. */
  .head {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 0;
    z-index: 3;
    pointer-events: none;
  }

  .line {
    position: absolute;
    top: 0;
    bottom: 0;
    left: -1px;
    width: 2px;
    background: var(--ink);
    outline: 1px solid var(--bg);
  }

  .grip {
    position: absolute;
    top: 0;
    left: -22px;
    width: 44px;
    height: 44px;
    pointer-events: auto;
    touch-action: none;
    cursor: ew-resize;
    outline: none;
  }

  /* A flag pointing down at the line. */
  .flag {
    position: absolute;
    top: 3px;
    left: 15px;
    width: 14px;
    height: 20px;
    background: var(--ink);
    clip-path: polygon(0 0, 100% 0, 100% 62%, 50% 100%, 0 62%);
  }

  .grip:focus-visible::after {
    content: '';
    position: absolute;
    top: 0;
    left: 11px;
    width: 18px;
    height: 26px;
    border: 2px solid var(--ink);
  }

  .probe {
    position: absolute;
    width: 0;
    height: 0;
    overflow: hidden;
    color: var(--ink-2);
  }
</style>
