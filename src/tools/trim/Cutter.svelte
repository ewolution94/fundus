<!--
  The Video shelf's preview and cut (F-701 Trim, F-703 Video to GIF): the video itself (from an
  object URL, playing inline), the strip of its frames with the two edges and the playhead, and the
  controls for both. The playhead is apart from the cut: a tap on the strip, a frame step or the
  arrow keys move it and the preview shows that frame; Play plays from it (and stops at the end edge
  when it started inside the part kept); Set start and Set end (I and O) put an edge where it is.
  Dragging an edge takes the playhead along, so the preview shows the edge's frame. The edges sit on
  the video's frames: the start on the first frame kept, the end after the last. Typed times, Play the
  cut (from edge to edge) and Whole video stay. `oncommit` gets the part kept once a move ends; the
  tool makes its result for that. `cutTo` sets the part from outside (a snap to key frames).
-->
<script lang="ts">
  import { untrack, type Snippet } from 'svelte';
  import { ArrowLeftToLine, ArrowRightToLine, Brackets, Pause, Play, StepBack, StepForward } from '@lucide/svelte';
  import { words } from '../../lib/i18n.svelte.ts';
  import { shared } from '../../lib/settings.svelte.ts';
  import { space } from '../../lib/space.ts';
  import Strip from './Strip.svelte';
  import { BIG_STEP, endAt, formatTime, frameStep, headAt, isTrimmed, lastFrame, parseTime, playUntil, setEdge, startAt, whole, type Span } from './trim.ts';

  interface Props {
    src: string;
    duration: number;
    fps: number;
    thumbs: HTMLCanvasElement[];
    /** The part kept to begin with. */
    initial: Span;
    /** The longest part kept. */
    max?: number;
    muted: boolean;
    /** The picture's size as shown (turned upright), so the preview takes its room before the video
     *  has loaded, and nothing below it moves when it has. */
    width?: number;
    height?: number;
    /** The plate's caption: the video's facts. */
    caption: Snippet;
    oncommit: (span: Span) => void;
  }

  let { src, duration, fps, thumbs, initial, max = Infinity, muted, width = 0, height = 0, caption, oncommit }: Props = $props();

  const w = words({
    en: {
      trim: 'Cut',
      start: 'Start',
      end: 'End',
      kept: 'Kept',
      head: 'Playhead',
      play: 'Play',
      pause: 'Pause',
      back: 'Back a frame',
      on: 'On a frame',
      backTip: 'Back a frame (←), with Shift a second',
      onTip: 'On a frame (→), with Shift a second',
      setStart: 'Set start',
      setEnd: 'Set end',
      setStartTip: 'The start at the playhead (I)',
      setEndTip: 'The end after the playhead’s frame (O)',
      playCut: 'Play the cut',
      whole: 'Whole video',
      badTime: 'Type a time like {example}.',
      cantPlay: 'This browser can’t play it here; the saved file is fine.',
      preview: 'Preview',
    },
    de: {
      trim: 'Schnitt',
      start: 'Anfang',
      end: 'Ende',
      kept: 'Bleibt',
      head: 'Abspielposition',
      play: 'Abspielen',
      pause: 'Pause',
      back: 'Ein Bild zurück',
      on: 'Ein Bild weiter',
      backTip: 'Ein Bild zurück (←), mit Umschalt eine Sekunde',
      onTip: 'Ein Bild weiter (→), mit Umschalt eine Sekunde',
      setStart: 'Anfang setzen',
      setEnd: 'Ende setzen',
      setStartTip: 'Der Anfang an der Abspielposition (I)',
      setEndTip: 'Das Ende nach dem Bild der Abspielposition (O)',
      playCut: 'Ausschnitt abspielen',
      whole: 'Ganzes Video',
      badTime: 'Gib eine Zeit wie {example} ein.',
      cantPlay: 'Dieser Browser kann es hier nicht abspielen; die gespeicherte Datei ist in Ordnung.',
      preview: 'Vorschau',
    },
  });

  const EDGES = ['start', 'end'] as const;
  const mark = $derived(shared.decimal);
  const frame = $derived(1 / Math.max(1, fps));
  const limits = $derived({ frame, max });
  /** "Whole video" only when all of it may be kept. */
  const wholeFits = $derived(duration <= max + 1e-6);

  let span = $state<Span>(untrack(() => ({ ...initial })));
  /** The playhead: the start of the frame the preview shows. */
  let head = $state(untrack(() => initial.start));

  function commit() {
    show(head);
    oncommit({ ...span });
  }

  /** Sets the part kept from outside (the tool's snap to key frames). */
  export function cutTo(next: Span) {
    if (playing) pause();
    span = { ...next };
    commit();
  }

  // ── The preview ───────────────────────────────────────────────────────────────────────

  let player = $state<HTMLVideoElement>();
  /** What plays: on from the playhead, or the cut from edge to edge. */
  let playing = $state<'on' | 'cut' | null>(null);
  /** Where playing stops by itself (the end edge), or null to play on. */
  let stopAt: number | null = null;
  let cantPlay = $state(false);
  let frameReq = 0;
  let videoFrameReq = 0;

  /** The next time to show, while the preview is still seeking to the last one: a drag asks faster
   *  than a video seeks, so only the latest is kept. `rough` lets a key frame stand in (fastSeek). */
  let wanted: { t: number; rough: boolean } | null = null;

  /** Shows the frame that starts at `t`: seeks into its middle, so no rounding lands on its neighbour. */
  function show(t: number, rough = false) {
    wanted = { t: Math.min(Math.max(0, t + frame / 2), Math.max(0, duration - 0.001)), rough };
    if (player && !player.seeking) seekNext();
  }

  function seekNext() {
    if (!player || !wanted) return;
    const { t, rough } = wanted;
    wanted = null;
    try {
      if (rough && typeof player.fastSeek === 'function' && Math.abs(player.currentTime - t) > 0.5) player.fastSeek(t);
      else player.currentTime = t;
    } catch {
      // Not loaded far enough yet: the next move tries again.
    }
  }

  /** The playhead to `t` (from the strip, a step, a key). */
  function seek(t: number, done: boolean) {
    if (playing) pause();
    head = headAt(t, duration, frame);
    show(head, !done);
  }

  /** An edge moved: the playhead rides on it, on the first frame kept or the last. */
  function edgeMoved(next: Span, edge: 'start' | 'end') {
    if (playing) pause();
    span = next;
    head = headAt(edge === 'start' ? next.start : Math.max(next.start, next.end - frame), duration, frame);
    show(head, true);
  }

  async function play(what: 'on' | 'cut') {
    if (!player) return;
    if (playing) {
      const was = playing;
      pause();
      if (was === what) return;
    }
    cantPlay = false;
    let from = head;
    if (what === 'cut') {
      from = span.start;
      stopAt = span.end;
    } else {
      // At the very end, Play starts over, as players do.
      if (head >= lastFrame(duration, frame) - 1e-4) from = 0;
      stopAt = playUntil(span, from, frame);
    }
    head = headAt(from, duration, frame);
    wanted = null;
    playing = what;
    try {
      player.currentTime = from;
      await player.play();
      follow();
    } catch {
      playing = null;
      stopAt = null;
      cantPlay = true;
    }
  }

  /** The playhead follows what's shown, frame by frame where the browser tells (and stops at the
   *  end edge right on the last frame kept), otherwise on every animation frame. */
  function follow() {
    const p = player;
    if (!p || !playing) return;
    const exact = 'requestVideoFrameCallback' in p;
    if (exact) {
      const shown = (_now: number, meta: VideoFrameCallbackMetadata) => {
        if (!playing) return;
        head = headAt(meta.mediaTime, duration, frame);
        if (stopAt !== null && meta.mediaTime >= stopAt - frame * 1.5 + 1e-4) return finish();
        videoFrameReq = p.requestVideoFrameCallback(shown);
      };
      videoFrameReq = p.requestVideoFrameCallback(shown);
    }
    const tick = () => {
      if (!playing) return;
      const t = p.currentTime;
      if (!exact) head = headAt(t, duration, frame);
      if (stopAt !== null && t >= stopAt - frame / 2) return finish();
      frameReq = requestAnimationFrame(tick);
    };
    frameReq = requestAnimationFrame(tick);
  }

  /** At the end edge: paused on the last frame kept. */
  function finish() {
    const end = stopAt;
    pause();
    if (end === null) return;
    head = headAt(Math.max(span.start, end - frame), duration, frame);
    show(head);
  }

  function pause() {
    cancelAnimationFrame(frameReq);
    if (videoFrameReq && player && 'cancelVideoFrameCallback' in player) player.cancelVideoFrameCallback(videoFrameReq);
    videoFrameReq = 0;
    const p = player;
    if (p && playing) {
      p.pause();
      head = headAt(p.currentTime, duration, frame);
    }
    playing = null;
    stopAt = null;
  }

  function ended() {
    if (!playing) return;
    pause();
    head = lastFrame(duration, frame);
  }

  $effect(() => () => untrack(pause));

  // ── The playhead's controls ───────────────────────────────────────────────────────────

  function step(dir: 1 | -1, big: boolean) {
    const from = playing && player ? headAt(player.currentTime, duration, frame) : head;
    seek(big ? from + dir * BIG_STEP : frameStep(from, dir, frame), true);
  }

  function setStart() {
    if (playing) pause();
    span = startAt(span, head, duration, limits);
    commit();
  }

  function setEnd() {
    if (playing) pause();
    span = endAt(span, head, duration, limits);
    commit();
  }

  function reset() {
    span = whole(duration);
    commit();
  }

  /** A button clicked with a pointer lets go of the focus, so Space plays next instead of pressing
   *  it again; one used from the keyboard keeps it. */
  function letGo(e: MouseEvent) {
    if (e.detail > 0) (e.currentTarget as HTMLElement).blur();
  }

  // Space plays and pauses; the arrows step the playhead (with Shift a second); I and O set the
  // edges. Not while typing, in a dialog, or where the focused control has those keys itself.
  $effect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
      if (document.querySelector('[aria-modal="true"], dialog[open]')) return;
      const el = e.target instanceof Element ? e.target : null;
      if (el?.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        if (el?.closest('[role="slider"], [role="radio"], [role="tab"], [role="option"], [role="menuitem"], [role="switch"], audio, video')) return;
        e.preventDefault();
        step(e.key === 'ArrowLeft' ? -1 : 1, e.shiftKey);
      } else if (e.key === 'i' || e.key === 'I') {
        e.preventDefault();
        setStart();
      } else if (e.key === 'o' || e.key === 'O') {
        e.preventDefault();
        setEnd();
      }
    };
    addEventListener('keydown', keys);
    const off = space(() => (playing ? pause() : void play('on')));
    return () => {
      removeEventListener('keydown', keys);
      off();
    };
  });

  // ── Typed times ───────────────────────────────────────────────────────────────────────

  /** The field being typed in, and what's typed; otherwise the fields show the edges. */
  let typing = $state<{ edge: 'start' | 'end'; text: string } | null>(null);
  let badTime = $state(false);

  function typed(edge: 'start' | 'end') {
    if (typing?.edge !== edge) return;
    const t = parseTime(typing.text);
    typing = null;
    if (!Number.isFinite(t)) {
      badTime = true;
      return;
    }
    badTime = false;
    if (playing) pause();
    span = setEdge(span, edge, t, duration, limits);
    head = headAt(edge === 'start' ? span.start : Math.max(span.start, span.end - frame), duration, frame);
    commit();
  }
</script>

<figure class="plate">
  <div class="frame">
    <!-- svelte-ignore a11y_media_has_caption -->
    <video bind:this={player} {src} {muted} class:sized={width > 0 && height > 0} style:--w={width} style:--h={height} playsinline preload="auto" aria-label={w('preview')} onended={ended} onseeked={seekNext} onloadedmetadata={() => show(head)}></video>
  </div>
  <figcaption>{@render caption()}</figcaption>
</figure>
<Strip {thumbs} {duration} {span} {head} {frame} {max} onedge={edgeMoved} oncommit={commit} onseek={seek} />
<div class="deck">
  <button type="button" class="btn main play" class:ink={!playing} onclick={() => play('on')} aria-keyshortcuts="Space">
    {#if playing}<Pause aria-hidden="true" />{w('pause')}{:else}<Play aria-hidden="true" />{w('play')}{/if}
  </button>
  <button type="button" class="btn step" aria-label={w('back')} title={w('backTip')} aria-keyshortcuts="ArrowLeft" onclick={(e) => (letGo(e), step(-1, e.shiftKey))}>
    <StepBack aria-hidden="true" />
  </button>
  <button type="button" class="btn step" aria-label={w('on')} title={w('onTip')} aria-keyshortcuts="ArrowRight" onclick={(e) => (letGo(e), step(1, e.shiftKey))}>
    <StepForward aria-hidden="true" />
  </button>
</div>
<div class="grid" role="group" aria-label={w('trim')}>
  <div class="cell">
    <span class="label">{w('head')}</span>
    <output class="figure">{formatTime(head, mark)}</output>
  </div>
  <div class="cell">
    <span class="label">{w('kept')}</span>
    <output class="figure">{formatTime(span.end - span.start, mark)}</output>
  </div>
  {#each EDGES as edge (edge)}
    <label class="cell">
      <span class="label">{w(edge)}</span>
      <input
        class="field"
        type="text"
        inputmode="decimal"
        autocomplete="off"
        spellcheck="false"
        value={typing?.edge === edge ? typing.text : formatTime(span[edge], mark)}
        onfocus={(e) => {
          typing = { edge, text: e.currentTarget.value };
          e.currentTarget.select();
        }}
        oninput={(e) => (typing = { edge, text: e.currentTarget.value })}
        onblur={() => typed(edge)}
        onkeydown={(e) => e.key === 'Enter' && typed(edge)}
      />
    </label>
  {/each}
  <button type="button" class="btn act" title={w('setStartTip')} aria-keyshortcuts="I" onclick={(e) => (letGo(e), setStart())}>
    <ArrowLeftToLine aria-hidden="true" /><span>{w('setStart')}</span><kbd aria-hidden="true">I</kbd>
  </button>
  <button type="button" class="btn act" title={w('setEndTip')} aria-keyshortcuts="O" onclick={(e) => (letGo(e), setEnd())}>
    <ArrowRightToLine aria-hidden="true" /><span>{w('setEnd')}</span><kbd aria-hidden="true">O</kbd>
  </button>
  <button type="button" class="btn act" onclick={(e) => (letGo(e), play('cut'))}>
    <Brackets aria-hidden="true" /><span>{w('playCut')}</span>
  </button>
  {#if wholeFits}
    <button type="button" class="btn act" onclick={(e) => (letGo(e), reset())} disabled={!isTrimmed(span, duration)}><span>{w('whole')}</span></button>
  {/if}
</div>
{#if badTime}<p class="note bad" role="alert">{w('badTime', { example: formatTime(5.2, mark) })}</p>{/if}
{#if cantPlay}<p class="note">{w('cantPlay')}</p>{/if}

<style>
  video {
    display: block;
    max-width: 100%;
    max-height: min(56vh, 520px);
    width: auto;
    height: auto;
    background: var(--sunk);
  }

  /* Its room from the start, as the picture will fill it: no smaller than it'll be, no larger. */
  video.sized {
    aspect-ratio: auto var(--w) / var(--h);
    width: min(100%, calc(var(--w) * 1px), calc(min(56vh, 520px) * var(--w) / var(--h)));
  }

  /* Play, as wide as there's room, and a frame either way. */
  .deck {
    display: flex;
    gap: 8px;
  }

  .btn.main.play {
    flex: 1 1 auto;
    width: auto;
    min-width: 0;
  }

  .btn.step {
    flex: none;
    width: 56px;
    min-height: 56px;
    padding: 0;
  }

  .btn.step :global(svg) {
    width: 20px;
    height: 20px;
  }

  /* The playhead and the length kept, the edges' times, and what puts them: two columns, each
     edge over its own button. */
  .grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px 12px;
    align-items: end;
  }

  .cell {
    display: grid;
    gap: 4px;
    min-width: 0;
  }

  .cell .field {
    font-family: var(--mono);
    font-variant-numeric: tabular-nums;
    min-height: 44px;
  }

  .figure {
    font-family: var(--mono);
    font-size: 16px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    padding: 0 2px;
  }

  .btn.act {
    align-self: stretch;
    justify-content: flex-start;
    min-height: 44px;
    min-width: 0;
    padding-inline: 12px;
    white-space: normal;
    text-align: left;
  }

  .btn.act span {
    min-width: 0;
  }

  .btn.act :global(svg) {
    flex: none;
  }

  /* The letter in the sans: the mono's O reads as a zero. */
  kbd {
    display: none;
    margin-left: auto;
    padding: 0 5px;
    border: 1px solid var(--rule);
    border-radius: 2px;
    font-family: var(--sans);
    font-size: 12px;
    font-weight: 600;
    line-height: 18px;
    color: var(--ink-2);
  }

  /* The keys are shown where there's a keyboard to press them, and room beside the words. */
  @media (hover: hover) and (pointer: fine) and (min-width: 600px) {
    kbd {
      display: inline-block;
    }
  }
</style>
