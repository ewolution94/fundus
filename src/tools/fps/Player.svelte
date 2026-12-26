<!--
  F-204 Slow motion's preview: the video itself, played as slowly as it will be saved (the browser's
  own playback rate, so a speed shows the moment it's tapped, long before the file is made), and the
  Video shelf's strip under it. With a moment, the rate changes at its edges and playing goes round
  the moment, with a second of normal speed on either side.

  It starts by itself when a video comes in, without its sound (a button on the picture turns it on),
  and stays still where less motion is asked for. A tap on the picture, or Space, plays and pauses; a
  drag on the strip shows the frame under the finger and then plays on if it was playing.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { Pause, Play, Volume2, VolumeX } from '@lucide/svelte';
  import { words } from '../../lib/i18n.svelte.ts';
  import { still } from '../../lib/motion.svelte.ts';
  import { space } from '../../lib/space.ts';
  import Strip from '../trim/Strip.svelte';
  import { headAt, whole, type Span } from '../trim/trim.ts';
  import { slowAt } from './slow.ts';

  interface Props {
    src: string;
    duration: number;
    fps: number;
    /** As shown, turned already: the preview takes its room before the video has loaded. */
    width: number;
    height: number;
    thumbs: HTMLCanvasElement[];
    /** How many times slower. */
    speed: number;
    /** The moment slowed down; null for all of it. */
    span: Span | null;
    /** It has a sound track, and the sound is kept. */
    sound: boolean;
    /** An edge moved; `done` once the move ends. */
    onspan: (span: Span, done: boolean) => void;
  }

  let { src, duration, fps, width, height, thumbs, speed, span, sound, onspan }: Props = $props();

  const w = words({
    en: {
      play: 'Play',
      pause: 'Pause',
      soundOn: 'Turn the preview’s sound on',
      soundOff: 'Turn the preview’s sound off',
      slower: '{k}× slower',
      normal: 'Normal speed',
      from: 'Slow from',
      until: 'Slow until',
      preview: 'Preview',
      cantPlay: 'This browser can’t play it here; the saved file is fine.',
    },
    de: {
      play: 'Abspielen',
      pause: 'Pause',
      soundOn: 'Ton der Vorschau einschalten',
      soundOff: 'Ton der Vorschau ausschalten',
      slower: '{k}× langsamer',
      normal: 'Normales Tempo',
      from: 'Langsam ab',
      until: 'Langsam bis',
      preview: 'Vorschau',
      cantPlay: 'Dieser Browser kann es hier nicht abspielen; die gespeicherte Datei ist in Ordnung.',
    },
  });

  const frame = $derived(1 / Math.max(1, fps));
  let player = $state<HTMLVideoElement>();
  let playing = $state(false);
  /** Started by itself: without sound until it's asked for. */
  let quiet = $state(false);
  let cantPlay = $state(false);
  let head = $state(0);
  const slow = $derived(slowAt(head, span));

  /** Where playing goes round when there's a moment: it, and a second on either side. */
  const round = $derived(span ? { start: Math.max(0, span.start - 1), end: Math.min(duration, span.end + 1) } : null);

  // ── The rate ──────────────────────────────────────────────────────────────────────────

  function pace(t: number) {
    if (!player) return;
    const rate = slowAt(t, span) ? 1 / speed : 1;
    if (Math.abs(player.playbackRate - rate) > 1e-6) player.playbackRate = rate;
  }

  // Another speed, or another moment: heard and seen at once, playing or not.
  $effect(() => {
    void speed;
    void span;
    untrack(() => player && pace(player.currentTime));
  });

  function loaded() {
    if (!player) return;
    // A freshly loaded video is back at its own rate.
    player.preservesPitch = false;
    pace(0);
  }

  $effect(() => {
    const p = player;
    if (!p) return;
    // Deeper as it gets slower, as the saved file will sound.
    p.preservesPitch = false;
    return () => {
      // Lets go of the file: Safari's engine goes on reading a video that has left the page.
      p.removeAttribute('src');
      p.load();
    };
  });

  let started = false;
  function ready() {
    if (started || still()) return;
    started = true;
    quiet = true;
    void play();
  }

  // ── Playing ───────────────────────────────────────────────────────────────────────────

  let request = 0;
  /** An edge moved since it last played: play the moment, from a second before it. */
  let fresh = false;

  async function play() {
    if (!player || playing) return;
    cantPlay = false;
    if (fresh && round) seek(round.start);
    fresh = false;
    playing = true;
    try {
      pace(player.currentTime);
      await player.play();
      cancelAnimationFrame(request);
      request = requestAnimationFrame(follow);
    } catch (error) {
      playing = false;
      // A browser that wants a tap first isn't one that can't play.
      if ((error as { name?: string })?.name === 'NotSupportedError') cantPlay = true;
    }
  }

  function pause() {
    cancelAnimationFrame(request);
    playing = false;
    player?.pause();
  }

  let before = 0;
  function follow() {
    if (!playing || !player) return;
    const t = player.currentTime;
    // Only when it played past the end of the round: a playhead put further on plays on from there.
    if (round && before < round.end && t >= round.end - frame / 2) seek(round.start);
    else {
      head = headAt(t, duration, frame);
      before = t;
      pace(t);
    }
    request = requestAnimationFrame(follow);
  }

  const toggle = () => (playing ? pause() : void play());

  $effect(() => {
    const off = space(toggle);
    return () => {
      off();
      untrack(pause);
    };
  });

  // The browser paused it itself (another app took the sound, the page went to the background).
  function paused() {
    if (playing && player && !player.ended) {
      cancelAnimationFrame(request);
      playing = false;
    }
  }

  // Switched to one moment: start by showing it.
  let had = untrack(() => !!span);
  $effect(() => {
    const has = !!span;
    untrack(() => {
      if (has && !had && round) seek(round.start);
      had = has;
    });
  });

  // ── The playhead ──────────────────────────────────────────────────────────────────────

  /** The next time to show, while it's still seeking to the last: a drag asks faster than that. */
  let wanted: number | null = null;

  /** Shows the frame that starts at `t`: seeks into its middle, so no rounding lands on its neighbour. */
  function seek(t: number) {
    head = headAt(t, duration, frame);
    before = head;
    wanted = Math.min(head + frame / 2, Math.max(0, duration - 0.001));
    if (player && !player.seeking) seekNext();
  }

  function seekNext() {
    if (!player || wanted === null) return;
    const t = wanted;
    wanted = null;
    try {
      player.currentTime = t;
      pace(t);
    } catch {
      // Not loaded far enough yet: the next move tries again.
    }
  }

  /** It was playing when a drag took over: it plays on once that ends. */
  let resume = false;
  function hold() {
    if (!playing) return;
    resume = true;
    pause();
  }
  function letGo() {
    if (resume) void play();
    resume = false;
  }

  function moved(next: Span, edge: 'start' | 'end') {
    hold();
    fresh = true;
    onspan(next, false);
    seek(edge === 'start' ? next.start : Math.max(next.start, next.end - frame));
  }

  function settled() {
    if (span) onspan(span, true);
    letGo();
  }

  function sought(t: number, done: boolean) {
    hold();
    fresh = false;
    seek(t);
    if (done) letGo();
  }
</script>

<div class="pic" style:--w={width} style:--h={height}>
  <!-- svelte-ignore a11y_media_has_caption -->
  <video
    bind:this={player}
    {src}
    muted={!sound || quiet}
    loop
    playsinline
    preload="auto"
    aria-label={w('preview')}
    onloadedmetadata={loaded}
    oncanplay={ready}
    onseeked={seekNext}
    onpause={paused}
  ></video>
  <button type="button" class="over" aria-label={playing ? w('pause') : w('play')} aria-keyshortcuts="Space" onclick={toggle}>
    <span class="chip">{#if playing}<Pause aria-hidden="true" />{:else}<Play aria-hidden="true" />{/if}</span>
  </button>
  <span class="tempo" class:slow aria-hidden="true">{slow ? w('slower', { k: speed }) : w('normal')}</span>
  {#if sound}
    <button type="button" class="chip hear" aria-label={quiet ? w('soundOn') : w('soundOff')} onclick={() => (quiet = !quiet)}>
      {#if quiet}<VolumeX aria-hidden="true" />{:else}<Volume2 aria-hidden="true" />{/if}
    </button>
  {/if}
</div>
<Strip {thumbs} {duration} span={span ?? whole(duration)} {head} {frame} edges={!!span} names={{ start: w('from'), end: w('until') }} onedge={moved} oncommit={settled} onseek={sought} />
{#if cantPlay}<p class="note">{w('cantPlay')}</p>{/if}

<style>
  /* As large as the picture will be, from the start. */
  .pic {
    --most: min(56vh, 520px);
    position: relative;
    aspect-ratio: var(--w) / var(--h);
    width: min(100%, calc(var(--w) * 1px), calc(var(--most) * var(--w) / var(--h)));
    min-width: min(100%, 180px);
    margin-inline: auto;
    border: 1px solid var(--ink);
    background: var(--sunk);
    overflow: hidden;
  }

  video {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  /* The whole picture plays and pauses; the square says which. */
  .over {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: end start;
    padding: 8px;
  }

  .over:focus-visible {
    outline-offset: -4px;
  }

  /* Ink on whatever the picture shows, the same in both themes. */
  .chip {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    background: #121212;
    color: #fff;
    border-radius: 2px;
  }

  .chip :global(svg) {
    width: 20px;
    height: 20px;
  }

  .hear {
    position: absolute;
    right: 8px;
    bottom: 8px;
  }

  .tempo {
    position: absolute;
    top: 8px;
    left: 8px;
    padding: 5px 7px 4px;
    font-family: var(--mono);
    font-size: 11px;
    font-weight: 600;
    line-height: 1.2;
    background: #121212;
    color: #fff;
    pointer-events: none;
  }

  .tempo.slow {
    background: var(--mark);
    color: var(--mark-ink);
  }
</style>
