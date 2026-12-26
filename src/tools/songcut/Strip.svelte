<!--
  The song's strip (F-308 Trim a song, F-309 Song to video): a lane with the time or the bars'
  numbers, the waveform under it with the part kept under the highlighter between two edges, and the
  playhead, a line across both with a grip in the lane: the Video shelf's strip (tools/trim/Strip.svelte),
  drawn for a sound and with a window that zooms (`view`).

  A tap or a drag anywhere that isn't an edge moves the playhead; dragging an edge moves that edge,
  which sits on the grid when `step` says so. A mouse drags at once; a finger drags the edges and the
  grip at once, anywhere else once it moves sideways, so an upward swipe still scrolls the page. Two
  fingers, or the wheel with Ctrl or Cmd (a trackpad's pinch), zoom; the wheel sideways moves along.
  With the focus on an edge or the playhead, the arrows move it a step, Shift or Page Up and Down a
  bigger one, Home and End to the ends. The fades show in the waveform.
-->
<script lang="ts">
  import { words } from '../../lib/i18n.svelte.ts';
  import { shared } from '../../lib/settings.svelte.ts';
  import { barSec, beatSec, fitFades, formatPlace, formatTime, gainAt, isTrimmed, lineFrom, panTo, ruler, zoomBy, zoomed, type Fades, type Grid, type Span, type Step } from './songcut.ts';

  type Edge = 'start' | 'end';

  interface Props {
    peaks: Float32Array;
    top: number;
    duration: number;
    span: Span;
    head: number;
    playing: boolean;
    view: Span;
    /** Where the bars fall; null while they're looked for. */
    grid: Grid | null;
    step: Step;
    /** Whether the end is called by the last bar or beat kept, or by the one it stops at. */
    endBar: boolean;
    fades: Fades;
    onedge: (edge: Edge, to: number) => void;
    oncommit: () => void;
    onseek: (t: number) => void;
    onview: (view: Span) => void;
  }

  let { peaks, top, duration, span, head, playing, view, grid, step, endBar, fades, onedge, oncommit, onseek, onview }: Props = $props();

  const w = words({
    en: {
      start: 'Start of the part kept',
      end: 'End of the part kept',
      head: 'Playhead',
      along: 'Move along the song',
      bar: 'Bar {n}',
      keys: 'Tap or drag the waveform to move the playhead, drag an edge to move it. With the focus on an edge or the playhead, the arrow keys move it a step, with Shift a bigger one.',
    },
    de: {
      start: 'Anfang des Ausschnitts',
      end: 'Ende des Ausschnitts',
      head: 'Abspielposition',
      along: 'Im Song verschieben',
      bar: 'Takt {n}',
      keys: 'Tipp oder zieh auf der Wellenform, um die Abspielposition zu setzen, zieh einen Rand, um ihn zu verschieben. Mit dem Fokus auf einem Rand oder der Abspielposition bewegen ihn die Pfeiltasten um einen Schritt, mit Umschalt um einen größeren.',
    },
  });

  const EDGES: Edge[] = ['start', 'end'];
  const uid = `song-${Math.random().toString(36).slice(2, 8)}`;
  const NONE: Grid = { bpm: 120, offset: 0, beats: 4 };
  const g = $derived(grid ?? NONE);
  const mark = $derived(shared.decimal);
  const cut = $derived(isTrimmed(span, duration));
  const near = $derived(zoomed(view, duration));

  let track: HTMLDivElement;
  let field: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let lane: HTMLCanvasElement;
  let map = $state<HTMLDivElement>();
  let mapCanvas = $state<HTMLCanvasElement>();
  let inkProbe: HTMLSpanElement;
  let onProbe: HTMLSpanElement;
  let offProbe: HTMLSpanElement;
  let ruleProbe: HTMLSpanElement;
  let width = $state(0);
  let height = $state(0);
  let laneHeight = $state(0);
  // Bumped when the theme changes: the canvases read their colours from the page.
  let themeTick = $state(0);

  $effect(() => {
    const size = new ResizeObserver(() => {
      width = field.clientWidth;
      height = field.clientHeight;
      laneHeight = lane.clientHeight;
    });
    size.observe(field);
    const bump = () => themeTick++;
    const attrs = new MutationObserver(bump);
    attrs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-palette'] });
    const scheme = matchMedia('(prefers-color-scheme: dark)');
    scheme.addEventListener('change', bump);
    void document.fonts?.ready.then(bump);
    return () => {
      size.disconnect();
      attrs.disconnect();
      scheme.removeEventListener('change', bump);
    };
  });

  const ratio = () => Math.min(3, devicePixelRatio || 1);
  const colour = (probe: HTMLElement) => getComputedStyle(probe).color;

  function sized(c: HTMLCanvasElement, wide: number, high: number) {
    const dpr = ratio();
    c.width = Math.round(wide * dpr);
    c.height = Math.round(high * dpr);
    const ctx = c.getContext('2d');
    ctx?.clearRect(0, 0, c.width, c.height);
    return ctx ? { ctx, dpr } : null;
  }

  /** The loudest peak between two moments, 0–1 of the loudest there is. */
  function loudest(from: number, to: number): number {
    const a = Math.max(0, Math.floor((from / duration) * peaks.length));
    const b = Math.min(peaks.length, Math.max(a + 1, Math.floor((to / duration) * peaks.length)));
    let m = 0;
    for (let i = a; i < b; i++) if (peaks[i] > m) m = peaks[i];
    return m / top;
  }

  $effect(() => {
    void themeTick;
    draw(width, height, view, span, cut, fitFades(fades, span.end - span.start), step === 'time' ? null : grid);
  });

  /** Bars of two pixels in ink, or, once something is cut off, the highlighter's ink on the part kept
   *  and the paler one on what goes; the fades slope them; the grid's lines behind. */
  function draw(wide: number, high: number, v: Span, s: Span, trimmed: boolean, f: Fades, lines: Grid | null) {
    if (!wide || !high || !canvas) return;
    const made = sized(canvas, wide, high);
    if (!made) return;
    const { ctx, dpr } = made;
    const [ink, on, off, rule] = [inkProbe, onProbe, offProbe, ruleProbe].map(colour);
    const secs = v.end - v.start;
    const x = (t: number) => ((t - v.start) / secs) * canvas.width;
    if (lines) {
      const line = (sec: number, alpha: number) => {
        if ((sec / secs) * wide < 7) return;
        ctx.globalAlpha = alpha;
        for (let n = Math.ceil((v.start - lines.offset) / sec); lines.offset + n * sec <= v.end; n++) {
          const t = lines.offset + n * sec;
          ctx.fillStyle = trimmed && t > s.start && t < s.end ? on : ink;
          if (t >= 0) ctx.fillRect(Math.round(x(t)), 0, Math.max(1, Math.round(dpr / 2)), canvas.height);
        }
        ctx.globalAlpha = 1;
      };
      line(beatSec(lines), 0.16);
      line(barSec(lines), 0.42);
    } else {
      ctx.fillStyle = rule;
      ctx.fillRect(0, Math.round(canvas.height / 2), canvas.width, Math.max(1, dpr / 2));
    }
    const pitch = 3 * dpr;
    const mid = canvas.height / 2;
    const reach = mid - 8 * dpr;
    const n = Math.floor(canvas.width / pitch);
    const each = secs / n;
    for (let i = 0; i < n; i++) {
      const t = v.start + i * each;
      const inside = t + each / 2 >= s.start && t + each / 2 <= s.end;
      const gain = inside ? gainAt(t + each / 2 - s.start, s.end - s.start, f) : 1;
      const half = Math.max(dpr / 2, loudest(t, t + each) * gain * reach);
      ctx.fillStyle = !trimmed ? ink : inside ? on : off;
      ctx.fillRect(i * pitch, mid - half, 2 * dpr, half * 2);
    }
  }

  $effect(() => {
    void themeTick;
    number(width, laneHeight, view, g, step === 'time' || !grid ? 'time' : step);
  });

  /** The lane: its marks, and a number at the longer ones (seconds, or bars from 1). */
  function number(wide: number, high: number, v: Span, grid: Grid, what: Step) {
    if (!wide || !high || !lane) return;
    const made = sized(lane, wide, high);
    if (!made) return;
    const { ctx, dpr } = made;
    ctx.fillStyle = colour(offProbe);
    ctx.font = `${10 * dpr}px ${getComputedStyle(lane).fontFamily}`;
    const secs = v.end - v.start;
    const { every, label, from } = ruler(v, wide, grid, what);
    for (let i = Math.ceil((v.start - from) / every - 1e-6); from + i * every <= v.end + 1e-6; i++) {
      const t = from + i * every;
      if (t < -1e-6) continue;
      const at = Math.round(((t - v.start) / secs) * lane.width);
      const k = ((t - from) / label) as number;
      const long = Math.abs(k - Math.round(k)) < 1e-3;
      const tall = (long ? 11 : 5) * dpr;
      ctx.fillRect(Math.min(lane.width - dpr, at), lane.height - tall, dpr, tall);
      if (!long) continue;
      const text = what === 'time' ? short(t, label) : String(Math.round((t - from) / barSec(grid)) + 1);
      if (at + ctx.measureText(text).width + 6 * dpr < lane.width) ctx.fillText(text, at + 4 * dpr, lane.height - 5 * dpr);
    }
  }

  const short = (t: number, label: number) => {
    const m = Math.floor(t / 60 + 1e-6);
    const s = Math.max(0, t - m * 60);
    const text = label < 1 ? s.toFixed(1).padStart(4, '0').replace('.', mark === 'comma' ? ',' : '.') : String(Math.round(s)).padStart(2, '0');
    return `${m}:${text}`;
  };

  // ── The whole song under a close look: the window on it ─────────────────────────────────

  $effect(() => {
    void themeTick;
    if (!near || !map || !mapCanvas || !width) return;
    const made = sized(mapCanvas, map.clientWidth, map.clientHeight);
    if (!made) return;
    const { ctx, dpr } = made;
    ctx.fillStyle = colour(offProbe);
    const n = Math.floor(mapCanvas.width / (2 * dpr));
    for (let i = 0; i < n; i++) {
      const half = Math.max(dpr / 2, (loudest((i / n) * duration, ((i + 1) / n) * duration) * (mapCanvas.height - 6 * dpr)) / 2);
      ctx.fillRect(i * 2 * dpr, mapCanvas.height / 2 - half, dpr, half * 2);
    }
  });

  let mapping: number | null = null;

  function pan(e: PointerEvent) {
    if (!map) return;
    const r = map.getBoundingClientRect();
    const size = view.end - view.start;
    onview(panTo(size, ((e.clientX - r.left) / Math.max(1, r.width)) * duration - size / 2, duration));
  }

  function mapKey(e: KeyboardEvent) {
    const size = view.end - view.start;
    const by = { ArrowLeft: -size / 4, ArrowDown: -size / 4, PageDown: -size, ArrowRight: size / 4, ArrowUp: size / 4, PageUp: size, Home: -duration, End: duration }[e.key];
    if (by === undefined || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault();
    onview(panTo(size, view.start + by, duration));
  }

  // While it plays, the window turns the page once the playhead reaches its end.
  $effect(() => {
    if (!playing || !near || grab || (head >= view.start && head <= view.end)) return;
    const size = view.end - view.start;
    onview(panTo(size, head - size * 0.05, duration));
  });

  // ── Pointer ─────────────────────────────────────────────────────────────────────────────

  type Grab = { kind: 'edge'; edge: Edge; id: number; offset: number } | { kind: 'head'; id: number; offset: number } | { kind: 'pending'; id: number; x: number; y: number };
  let grab: Grab | null = null;
  /** The fingers down on the strip, for the pinch. */
  const fingers = new Map<number, number>();
  let pinch: { gap: number; view: Span } | null = null;

  const timeAt = (clientX: number, v = view) => {
    const r = field.getBoundingClientRect();
    return v.start + ((clientX - r.left) / Math.max(1, r.width)) * (v.end - v.start);
  };
  const primary = (e: PointerEvent) => !(e.pointerType === 'mouse' && e.button !== 0);

  function capture(el: Element, id: number) {
    try {
      el.setPointerCapture(id);
    } catch {
      // A pointer the page didn't see go down (a synthetic one): it still moves the strip.
    }
  }

  function downOnEdge(e: PointerEvent, edge: Edge) {
    if (!primary(e) || fingers.size > 1) return;
    e.preventDefault();
    e.stopPropagation();
    grab = { kind: 'edge', edge, id: e.pointerId, offset: (edge === 'start' ? span.start : span.end) - timeAt(e.clientX) };
    capture(e.currentTarget as Element, e.pointerId);
    (e.currentTarget as HTMLElement).focus({ preventScroll: true });
  }

  function downOnHead(e: PointerEvent) {
    if (!primary(e)) return;
    e.preventDefault();
    e.stopPropagation();
    grab = { kind: 'head', id: e.pointerId, offset: head - timeAt(e.clientX) };
    capture(e.currentTarget as Element, e.pointerId);
    (e.currentTarget as HTMLElement).focus({ preventScroll: true });
  }

  function downOnTrack(e: PointerEvent) {
    if (!primary(e)) return;
    // A position being typed is taken as it stands, and I, O and the arrows are the strip's again.
    const typing = document.activeElement;
    if (typing instanceof HTMLInputElement) typing.blur();
    if (e.pointerType === 'mouse') {
      e.preventDefault();
      grab = { kind: 'head', id: e.pointerId, offset: 0 };
      capture(track, e.pointerId);
      onseek(timeAt(e.clientX));
      return;
    }
    fingers.set(e.pointerId, e.clientX);
    if (fingers.size === 2) {
      const [a, b] = [...fingers.values()];
      pinch = { gap: Math.max(20, Math.abs(a - b)), view: { ...view } };
      grab = null;
      for (const id of fingers.keys()) capture(track, id);
    } else grab = { kind: 'pending', id: e.pointerId, x: e.clientX, y: e.clientY };
  }

  function moved(e: PointerEvent) {
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, e.clientX);
    if (pinch && fingers.size === 2) {
      const [a, b] = [...fingers.values()];
      onview(zoomBy(pinch.view, Math.max(20, Math.abs(a - b)) / pinch.gap, timeAt((a + b) / 2, pinch.view), duration));
      return;
    }
    if (!grab || e.pointerId !== grab.id) return;
    if (grab.kind === 'pending') {
      const dx = Math.abs(e.clientX - grab.x);
      if (dx <= 6 || dx <= Math.abs(e.clientY - grab.y)) return;
      grab = { kind: 'head', id: e.pointerId, offset: 0 };
      capture(track, e.pointerId);
    }
    const t = timeAt(e.clientX) + grab.offset;
    if (grab.kind === 'edge') onedge(grab.edge, t);
    else onseek(t);
    // Past the window's edge, the window comes along.
    if (near && (t < view.start || t > view.end)) onview(panTo(view.end - view.start, view.start + (t < view.start ? t - view.start : t - view.end), duration));
  }

  function lift(e: PointerEvent, tap: boolean) {
    fingers.delete(e.pointerId);
    if (pinch) {
      if (fingers.size === 0) pinch = null;
      return;
    }
    if (!grab || e.pointerId !== grab.id) return;
    const held = grab;
    grab = null;
    if (held.kind === 'pending' && tap) onseek(timeAt(e.clientX));
    else if (held.kind === 'edge') oncommit();
  }

  $effect(() => {
    // Not passive: the pinch would zoom the page.
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        onview(zoomBy(view, Math.exp(-e.deltaY / (e.ctrlKey && Math.abs(e.deltaY) < 40 ? 60 : 240)), timeAt(e.clientX), duration));
      } else if (near && Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        e.preventDefault();
        const size = view.end - view.start;
        onview(panTo(size, view.start + (e.deltaX / Math.max(1, width)) * size, duration));
      }
    };
    track.addEventListener('wheel', wheel, { passive: false });
    return () => track.removeEventListener('wheel', wheel);
  });

  // ── Keys ────────────────────────────────────────────────────────────────────────────────

  let commitTimer: ReturnType<typeof setTimeout> | undefined;

  /** Where a key takes `now`: a tenth of a second (a hundredth in a close look), a beat or a bar. */
  function keyTo(e: KeyboardEvent, now: number): number | null {
    if (e.metaKey || e.ctrlKey || e.altKey) return null;
    if (e.key === 'Home') return 0;
    if (e.key === 'End') return duration;
    const page = e.key === 'PageUp' || e.key === 'PageDown';
    if (!page && !e.key.startsWith('Arrow')) return null;
    const dir = e.key === 'ArrowLeft' || e.key === 'ArrowDown' || e.key === 'PageDown' ? -1 : 1;
    const big = page || e.shiftKey;
    if (step === 'time') return now + dir * (big ? 1 : view.end - view.start < 20 ? 0.01 : 0.1);
    if (!big) return lineFrom(now, dir, g, step, duration);
    return now + dir * (step === 'beat' ? barSec(g) : 4 * barSec(g));
  }

  function edgeKey(e: KeyboardEvent, edge: Edge) {
    const to = keyTo(e, span[edge]);
    if (to === null) return;
    e.preventDefault();
    onedge(edge, to);
    clearTimeout(commitTimer);
    commitTimer = setTimeout(settle, 400);
  }

  function settle() {
    if (commitTimer === undefined) return;
    clearTimeout(commitTimer);
    commitTimer = undefined;
    oncommit();
  }

  function headKey(e: KeyboardEvent) {
    const to = keyTo(e, head);
    if (to === null) return;
    e.preventDefault();
    onseek(to);
  }

  const share = (t: number) => (t - view.start) / Math.max(1e-6, view.end - view.start);
  const pct = (t: number) => `${share(t) * 100}%`;
  const inView = (t: number) => share(t) >= -0.0005 && share(t) <= 1.0005;
  const spoken = (t: number, edge: Edge) => (step === 'time' ? formatTime(t, mark) : w('bar', { n: formatPlace(t, g, step, edge, endBar) }));
</script>

<div class="strip" class:near>
  <!-- The strip follows a pointer captured by it, an edge or the grip; the keys live on those. -->
  <div class="track" role="presentation" bind:this={track} onpointerdown={downOnTrack} onpointermove={moved} onpointerup={(e) => lift(e, true)} onpointercancel={(e) => lift(e, false)}>
    <canvas class="lane" bind:this={lane} aria-hidden="true"></canvas>
    <div class="wavefield" bind:this={field}>
      {#if cut}<span class="kept" style:left={`${Math.max(0, share(span.start)) * 100}%`} style:right={`${Math.max(0, 1 - share(span.end)) * 100}%`} hidden={share(span.start) > 1 || share(span.end) < 0}></span>{/if}
      <canvas bind:this={canvas} aria-hidden="true"></canvas>
    </div>
    <span id={uid} class="sr">{w('keys')}</span>
    {#each EDGES as edge (edge)}
      <div
        class="edge {edge}"
        class:away={!inView(span[edge])}
        role="slider"
        tabindex="0"
        aria-label={w(edge)}
        aria-describedby={uid}
        aria-valuemin={0}
        aria-valuemax={Math.round(duration * 100) / 100}
        aria-valuenow={Math.round(span[edge] * 100) / 100}
        aria-valuetext={spoken(span[edge], edge)}
        style:left={pct(Math.min(view.end, Math.max(view.start, span[edge])))}
        onpointerdown={(e) => downOnEdge(e, edge)}
        onkeydown={(e) => edgeKey(e, edge)}
        onblur={settle}
      >
        <span class="tab"></span>
      </div>
    {/each}
    <div class="head" class:away={!inView(head)} style:left={pct(Math.min(view.end, Math.max(view.start, head)))}>
      <span class="line" class:lit={cut && head >= span.start && head <= span.end}></span>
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
    <span class="probe ink" bind:this={inkProbe} aria-hidden="true"></span>
    <span class="probe on" bind:this={onProbe} aria-hidden="true"></span>
    <span class="probe off" bind:this={offProbe} aria-hidden="true"></span>
    <span class="probe thin" bind:this={ruleProbe} aria-hidden="true"></span>
  </div>
</div>
{#if near}
  <div
    class="map"
    bind:this={map}
    role="slider"
    tabindex="0"
    aria-label={w('along')}
    aria-valuemin={0}
    aria-valuemax={Math.round(duration)}
    aria-valuenow={Math.round(view.start)}
    aria-valuetext={`${formatTime(view.start, mark)} – ${formatTime(view.end, mark)}`}
    onpointerdown={(e) => {
      if (!primary(e)) return;
      mapping = e.pointerId;
      capture(e.currentTarget, e.pointerId);
      pan(e);
    }}
    onpointermove={(e) => mapping === e.pointerId && pan(e)}
    onpointerup={() => (mapping = null)}
    onpointercancel={() => (mapping = null)}
    onkeydown={mapKey}
  >
    <canvas bind:this={mapCanvas} aria-hidden="true"></canvas>
    {#if cut}<span class="part" style:left={`${(span.start / duration) * 100}%`} style:width={`${((span.end - span.start) / duration) * 100}%`}></span>{/if}
    <span class="window" style:left={`${(view.start / duration) * 100}%`} style:width={`${((view.end - view.start) / duration) * 100}%`}></span>
  </div>
{/if}

<style>
  .strip {
    --lane: 28px;
    --field: 116px;
    position: relative;
    height: calc(var(--lane) + var(--field));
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
      --field: 148px;
    }
  }

  .track {
    position: relative;
    height: 100%;
    /* An upward swipe still scrolls the page; a sideways one moves the playhead. */
    touch-action: pan-y;
    cursor: pointer;
  }

  .lane {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: var(--lane);
    border-bottom: 1px solid var(--ink);
    font-family: var(--mono);
  }

  .wavefield {
    position: absolute;
    inset: var(--lane) 0 0;
  }

  .wavefield canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  /* The part kept, under the highlighter. */
  .kept {
    position: absolute;
    top: 0;
    bottom: 0;
    background: var(--mark);
  }

  /* An edge: a line the height of the waveform with a tab on its outer side; what takes a finger is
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

  /* Outside the window: still there for the keys, not to be seen or grabbed at its border. */
  .away {
    opacity: 0;
    pointer-events: none;
  }

  .edge.away:focus-visible {
    opacity: 1;
  }

  /* The playhead: a line across the lane and the waveform, a grip in the lane. */
  .head {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 0;
    z-index: 3;
    pointer-events: none;
  }

  .head.away .grip {
    pointer-events: none;
  }

  .line {
    position: absolute;
    top: 0;
    bottom: 0;
    left: -1px;
    width: 2px;
    background: var(--ink);
  }

  /* On the highlighter, its own ink. */
  .line.lit {
    background: linear-gradient(var(--ink) var(--lane), var(--mark-ink) var(--lane));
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

  /* The whole song, small, with the window on it. */
  .map {
    position: relative;
    height: 44px;
    margin-top: -1px;
    border: 1px solid var(--ink);
    background: var(--bg);
    touch-action: pan-y;
    cursor: grab;
    overflow: clip;
    outline: none;
  }

  .map canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  .part {
    position: absolute;
    bottom: 0;
    height: 4px;
    background: var(--mark);
  }

  .window {
    position: absolute;
    top: 0;
    bottom: 0;
    min-width: 6px;
    border: 2px solid var(--ink);
    background: color-mix(in srgb, var(--ink) 10%, transparent);
  }

  .map:focus-visible .window {
    outline: 3px solid var(--mark);
  }

  .probe {
    position: absolute;
    width: 0;
    height: 0;
    overflow: hidden;
  }

  .probe.ink {
    color: var(--ink);
  }

  .probe.on {
    color: var(--mark-ink);
  }

  .probe.off {
    color: var(--ink-2);
  }

  .probe.thin {
    color: var(--rule);
  }
</style>
