<!--
  The Video shelf's preview and cut (F-701 Trim, F-703 Video to GIF): the video itself (from an
  object URL, playing inline), the strip of its frames with the two edges, the edges' times to type,
  how long the part kept runs, and Play, which plays just that part (from where a fast cut really
  starts). While an edge moves, the preview shows the frame under it. `oncommit` gets the part kept
  once a move ends; the tool makes its result for that.
-->
<script lang="ts">
  import { untrack, type Snippet } from 'svelte';
  import { Play, Square } from '@lucide/svelte';
  import { words } from '../../lib/i18n.svelte.ts';
  import { shared } from '../../lib/settings.svelte.ts';
  import Strip from './Strip.svelte';
  import { formatTime, isTrimmed, parseTime, setEdge, whole, type Span } from './trim.ts';

  interface Props {
    src: string;
    duration: number;
    fps: number;
    thumbs: HTMLCanvasElement[];
    /** The part kept to begin with. */
    initial: Span;
    /** The longest part kept. */
    max?: number;
    /** Where a cut of this part really starts (a fast cut: the key frame before), when not at its start. */
    leadOf?: (span: Span) => number | null;
    muted: boolean;
    /** The plate's caption: the video's facts. */
    caption: Snippet;
    oncommit: (span: Span) => void;
  }

  let { src, duration, fps, thumbs, initial, max = Infinity, leadOf, muted, caption, oncommit }: Props = $props();

  const w = words({
    en: {
      trim: 'Cut',
      start: 'Start',
      end: 'End',
      kept: 'Kept',
      play: 'Play',
      stop: 'Stop',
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
      play: 'Abspielen',
      stop: 'Stopp',
      whole: 'Ganzes Video',
      badTime: 'Gib eine Zeit wie {example} ein.',
      cantPlay: 'Dieser Browser kann es hier nicht abspielen; die gespeicherte Datei ist in Ordnung.',
      preview: 'Vorschau',
    },
  });

  const EDGES = ['start', 'end'] as const;
  const mark = $derived(shared.decimal);
  const frame = $derived(1 / Math.max(1, fps));
  /** "Whole video" only when all of it may be kept. */
  const wholeFits = $derived(duration <= max + 1e-6);

  let span = $state<Span>(untrack(() => ({ ...initial })));
  const lead = $derived(leadOf?.(span) ?? null);
  /** Where the part kept really starts. */
  const from = $derived(lead !== null && lead < span.start ? lead : span.start);

  function commit() {
    oncommit({ ...span });
  }

  function reset() {
    span = whole(duration);
    commit();
  }

  // ── The preview ───────────────────────────────────────────────────────────────────────

  let player = $state<HTMLVideoElement>();
  let playing = $state(false);
  let at = $state<number | null>(null);
  let cantPlay = $state(false);
  let frameReq = 0;

  /** Shows the frame at `t` (while an edge moves). */
  function show(t: number) {
    if (!player) return;
    if (playing) stop();
    try {
      if ('fastSeek' in player && typeof player.fastSeek === 'function' && Math.abs(player.currentTime - t) > 1) player.fastSeek(t);
      else player.currentTime = t;
    } catch {
      // Not loaded far enough yet: the next move tries again.
    }
  }

  function moved(next: Span, edge: 'start' | 'end') {
    span = next;
    show(edge === 'start' ? next.start : Math.max(next.start, next.end - frame / 2));
  }

  async function play() {
    if (!player) return;
    if (playing) return stop();
    cantPlay = false;
    try {
      player.currentTime = from;
      await player.play();
      playing = true;
      tick();
    } catch {
      cantPlay = true;
      stop();
    }
  }

  function tick() {
    if (!playing || !player) return;
    if (player.currentTime >= span.end || player.ended) return stop();
    at = player.currentTime;
    frameReq = requestAnimationFrame(tick);
  }

  function stop() {
    cancelAnimationFrame(frameReq);
    player?.pause();
    playing = false;
    at = null;
  }

  $effect(() => () => untrack(stop));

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
    span = setEdge(span, edge, t, duration, { max });
    show(edge === 'start' ? span.start : span.end);
    commit();
  }
</script>

<figure class="plate">
  <div class="frame">
    <!-- svelte-ignore a11y_media_has_caption -->
    <video bind:this={player} {src} {muted} playsinline preload="auto" aria-label={w('preview')} onended={stop}></video>
  </div>
  <figcaption>{@render caption()}</figcaption>
</figure>
<Strip {thumbs} {duration} {span} {at} {frame} {max} {lead} onchange={moved} oncommit={commit} />
<div class="times" role="group" aria-label={w('trim')}>
  {#each EDGES as edge (edge)}
    <label class="time">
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
  <div class="time">
    <span class="label">{w('kept')}</span>
    <output class="length">{formatTime(span.end - from, mark)}</output>
  </div>
  <div class="acts">
    <button type="button" class="btn act" onclick={play} aria-pressed={playing}>
      {#if playing}<Square aria-hidden="true" />{w('stop')}{:else}<Play aria-hidden="true" />{w('play')}{/if}
    </button>
    {#if wholeFits}<button type="button" class="btn act" onclick={reset} disabled={!isTrimmed(span, duration)}>{w('whole')}</button>{/if}
  </div>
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

  .times {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px 12px;
    align-items: end;
  }

  .time {
    display: grid;
    gap: 4px;
    min-width: 0;
  }

  .time .field {
    font-family: var(--mono);
    font-variant-numeric: tabular-nums;
    min-height: 44px;
  }

  .length {
    display: flex;
    align-items: center;
    min-height: 44px;
    padding: 0 2px;
    font-family: var(--mono);
    font-size: 16px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .acts {
    grid-column: 1 / -1;
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .btn.act {
    min-height: 44px;
    padding-inline: 14px;
  }

  @media (min-width: 1100px) {
    .times {
      grid-template-columns: repeat(3, minmax(0, 1fr)) auto;
    }

    .acts {
      grid-column: auto;
    }
  }
</style>
