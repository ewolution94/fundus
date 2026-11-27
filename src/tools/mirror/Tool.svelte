<!--
  F-805 Mirror: the front camera as a mirror, flipped left to right by default, filling the frame
  or fitting in it, zoomed (the camera's own zoom where the browser lets a page set it, a CSS scale
  for the rest), with a warm light frame around it if wanted. Freeze holds a still in a canvas in
  memory: never saved, gone when it's let go or the tool closes. Nothing is recorded; the stream
  stops when the tool closes or the page is hidden. The screen stays on while the camera is on.
-->
<script lang="ts">
  import { untrack, tick } from 'svelte';
  import { Camera, Snowflake, Play, Square } from '@lucide/svelte';
  import Seg from '../../components/kit/Seg.svelte';
  import Check from '../../components/kit/Check.svelte';
  import Enlarge from '../../components/kit/Enlarge.svelte';
  import { show, type Piece } from '../../lib/lightbox.svelte.ts';
  import { words } from '../../lib/i18n.svelte.ts';
  import { remember } from '../../lib/memory.svelte.ts';
  import { shared } from '../../lib/settings.svelte.ts';
  import { Awake } from '../../lib/awake.svelte.ts';
  import { lightRgb, css } from '../ringlight/ringlight.ts';
  import { openStream, stopStream, sizeOf, type StreamProblem } from './camera.ts';
  import { zoomPlan, stillSize, zoomLabel, MIN_ZOOM, MAX_ZOOM, STEP_ZOOM, type ZoomRange } from './mirror.ts';

  const w = words({
    en: {
      start: 'Start the mirror',
      startHint: 'The front camera, shown here and nowhere else.',
      stop: 'Stop the camera',
      again: 'Start again',
      starting: 'Starting the camera…',
      paused: 'The camera stopped while the page was hidden.',
      denied: 'The camera wasn’t allowed. Allow it for this site in the browser’s settings, then try again.',
      none: 'No camera found on this device.',
      busy: 'The camera is in use by another app. Close it there and try again.',
      failed: 'The camera didn’t start.',
      unsupported: 'This browser can’t use a camera on this page.',
      mirror: 'Mirror',
      flip: 'Left and right swapped',
      flipHint: 'As a mirror shows you. Off: as others see you.',
      picture: 'Picture',
      fill: 'Fill',
      fit: 'Fit',
      zoom: 'Zoom',
      zoomOwn: 'The camera’s own zoom',
      zoomScaled: 'Enlarged on the screen',
      light: 'Light',
      frame: 'A warm light around it',
      frameHint: 'The edge of the screen lights your face a little.',
      freeze: 'Freeze',
      live: 'Live again',
      frozen: 'A still, held in memory only. It goes when you let go or leave.',
      nothing: 'Nothing is recorded or saved: the picture stays on this screen and is gone when you leave.',
      view: 'Mirror',
      still: 'Still from the mirror',
      lockOn: 'The screen stays on while the mirror is on.',
      lockOff: 'This browser can’t keep the screen on: keep it awake yourself.',
      lockDenied: 'The browser didn’t let the screen stay on: keep it awake yourself.',
    },
    de: {
      start: 'Spiegel starten',
      startHint: 'Die Frontkamera, hier gezeigt und nirgendwo sonst.',
      stop: 'Kamera stoppen',
      again: 'Wieder starten',
      starting: 'Kamera startet…',
      paused: 'Die Kamera wurde angehalten, während die Seite verdeckt war.',
      denied: 'Die Kamera wurde nicht erlaubt. Erlaub sie für diese Seite in den Browser-Einstellungen und versuch es noch mal.',
      none: 'Auf diesem Gerät ist keine Kamera.',
      busy: 'Eine andere App benutzt die Kamera. Schließ sie dort und versuch es noch mal.',
      failed: 'Die Kamera ist nicht angegangen.',
      unsupported: 'Dieser Browser kann auf dieser Seite keine Kamera benutzen.',
      mirror: 'Spiegel',
      flip: 'Links und rechts vertauscht',
      flipHint: 'Wie ein Spiegel dich zeigt. Aus: wie andere dich sehen.',
      picture: 'Bild',
      fill: 'Füllen',
      fit: 'Einpassen',
      zoom: 'Zoom',
      zoomOwn: 'Der eigene Zoom der Kamera',
      zoomScaled: 'Auf dem Bildschirm vergrößert',
      light: 'Licht',
      frame: 'Ein warmes Licht drumherum',
      frameHint: 'Der Rand des Bildschirms beleuchtet dein Gesicht ein wenig.',
      freeze: 'Einfrieren',
      live: 'Wieder live',
      frozen: 'Ein Standbild, nur im Speicher. Es geht, wenn du loslässt oder gehst.',
      nothing: 'Nichts wird aufgenommen oder gespeichert: das Bild bleibt auf diesem Bildschirm und ist weg, wenn du gehst.',
      view: 'Spiegel',
      still: 'Standbild aus dem Spiegel',
      lockOn: 'Der Bildschirm bleibt an, solange der Spiegel an ist.',
      lockOff: 'Dieser Browser kann den Bildschirm nicht anlassen: halt ihn selbst wach.',
      lockDenied: 'Der Browser hat den Bildschirm nicht anlassen wollen: halt ihn selbst wach.',
    },
  });

  // How the mirror is set is kept; what it shows never is.
  const o = remember('mirror', { flip: true, fit: 'fill' as 'fill' | 'fit', zoom: 1, light: false });
  untrack(() => {
    if (!Number.isFinite(o.zoom)) o.zoom = 1;
    o.zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(o.zoom * 10) / 10));
    if (o.fit !== 'fill' && o.fit !== 'fit') o.fit = 'fill';
  });

  type Phase = 'off' | 'starting' | 'on' | 'paused';
  let phase = $state<Phase>('off');
  let problem = $state<StreamProblem | null>(null);
  let video = $state<HTMLVideoElement | null>(null);
  let still = $state<HTMLCanvasElement | null>(null);
  let frozen = $state(false);
  let range = $state<ZoomRange | null>(null);
  let size = $state<{ width: number; height: number } | null>(null);
  let stream: MediaStream | null = null;
  let tries = 0;
  // The screen stays on while the mirror shows the camera (asked again when the page shows again).
  const awake = new Awake();
  const canLock = typeof navigator !== 'undefined' && 'wakeLock' in navigator;

  const plan = $derived(zoomPlan(range, o.zoom));
  const transform = $derived([o.flip ? 'scaleX(-1)' : '', plan.css !== 1 ? `scale(${plan.css})` : ''].filter(Boolean).join(' ') || 'none');
  const warm = css(lightRgb(3200, 100));

  async function start() {
    if (phase === 'starting' || phase === 'on') return;
    const id = ++tries;
    problem = null;
    phase = 'starting';
    const got = await openStream({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    if (id !== tries) {
      stopStream(got.stream);
      return;
    }
    if (!got.stream) {
      problem = got.problem;
      phase = 'off';
      return;
    }
    stream = got.stream;
    const track = stream.getVideoTracks()[0];
    const caps = (track?.getCapabilities?.() ?? {}) as MediaTrackCapabilities & { zoom?: ZoomRange };
    range = caps.zoom && caps.zoom.max > caps.zoom.min ? { min: caps.zoom.min, max: caps.zoom.max, step: caps.zoom.step } : null;
    phase = 'on';
    void awake.set(true);
    await tick();
    if (!video || id !== tries) return;
    video.srcObject = stream;
    await video.play().catch(() => {});
    size = sizeOf(stream, video);
  }

  function stop(next: Phase = 'off') {
    tries++;
    stopStream(stream);
    stream = null;
    if (video) video.srcObject = null;
    letGo();
    range = null;
    size = null;
    phase = next;
    void awake.set(false);
  }

  // The camera's own zoom follows the slider where it has one.
  $effect(() => {
    const z = plan.track;
    if (z === null || phase !== 'on') return;
    const track = untrack(() => stream?.getVideoTracks()[0]);
    void track?.applyConstraints({ advanced: [{ zoom: z } as MediaTrackConstraintSet] }).catch(() => (range = null));
  });

  async function freeze() {
    if (!video || !video.videoWidth) return;
    frozen = true;
    await tick();
    if (!still || !video) return;
    const s = stillSize(video.videoWidth, video.videoHeight);
    still.width = s.width;
    still.height = s.height;
    still.getContext('2d')?.drawImage(video, 0, 0, s.width, s.height);
  }

  /** For the lightbox: the still as it was seen, turned like the mirror when it's flipped (a copy in
   *  memory, gone with the lightbox). */
  function stillPiece(): Piece | null {
    if (!still?.width) return null;
    if (!o.flip) return { source: still, label: w('still') };
    const copy = document.createElement('canvas');
    copy.width = still.width;
    copy.height = still.height;
    const ctx = copy.getContext('2d')!;
    ctx.scale(-1, 1);
    ctx.drawImage(still, -still.width, 0);
    return { source: copy, label: w('still') };
  }

  /** The still goes: its pixels are cleared, and the canvas with them. */
  function letGo() {
    if (still) {
      still.getContext('2d')?.clearRect(0, 0, still.width, still.height);
      still.width = 0;
      still.height = 0;
    }
    frozen = false;
  }

  $effect(() => {
    const hide = () => {
      if (document.visibilityState === 'hidden' && (phase === 'on' || phase === 'starting')) stop('paused');
    };
    document.addEventListener('visibilitychange', hide);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      stop();
      awake.destroy();
    };
  });

  const resizeLabel = $derived(size ? `${size.width} × ${size.height}` : '');
</script>

<div class="cols">
  <div class="stack">
    <div class="glass" class:lit={o.light} class:fit={o.fit === 'fit'} style:--warm={warm}>
      {#if phase === 'on'}
        <!-- svelte-ignore a11y_media_has_caption -->
        <video bind:this={video} playsinline muted autoplay aria-label={w('view')} class:gone={frozen} style:transform></video>
        {#if frozen}
          <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
          <canvas bind:this={still} class="still" aria-label={w('still')} style:transform onclick={() => stillPiece() && show(stillPiece()!)}></canvas>
          <Enlarge of={stillPiece} />
        {/if}
      {:else}
        <div class="idle">
          <Camera aria-hidden="true" />
          {#if phase === 'starting'}
            <p class="note" aria-live="polite">{w('starting')}</p>
          {:else}
            <button type="button" class="btn ink begin" onclick={start}>{phase === 'paused' ? w('again') : w('start')}</button>
            <p class="note">{phase === 'paused' ? w('paused') : w('startHint')}</p>
          {/if}
        </div>
      {/if}
    </div>
    {#if problem}<p class="note bad" role="alert">{w(problem)}</p>{/if}
    <p class="note">{frozen ? w('frozen') : w('nothing')}</p>
  </div>

  <div class="stack">
    <dl class="spec">
      <div>
        <dt>{w('mirror')}</dt>
        <dd><Check checked={o.flip} label={w('flip')} hint={w('flipHint')} onchange={(v) => (o.flip = v)} /></dd>
      </div>
      <div>
        <dt>{w('picture')}</dt>
        <dd>
          <Seg
            label={w('picture')}
            value={o.fit}
            options={[
              { value: 'fill', label: w('fill') },
              { value: 'fit', label: w('fit') },
            ]}
            onchange={(v) => (o.fit = v)}
          />
        </dd>
      </div>
      <div>
        <dt><label for="mirror-zoom">{w('zoom')}</label></dt>
        <dd>
          <div class="slide">
            <input id="mirror-zoom" class="range" type="range" min={MIN_ZOOM} max={MAX_ZOOM} step={STEP_ZOOM} value={o.zoom} aria-valuetext={zoomLabel(o.zoom, shared.decimal)} oninput={(e) => (o.zoom = Math.round(Number(e.currentTarget.value) * 10) / 10)} />
            <b class="m" data-zoom={o.zoom}>{zoomLabel(o.zoom, shared.decimal)}</b>
          </div>
          {#if phase === 'on' && o.zoom > 1}<span class="note">{plan.track !== null ? w('zoomOwn') : w('zoomScaled')}</span>{/if}
        </dd>
      </div>
      <div>
        <dt>{w('light')}</dt>
        <dd><Check checked={o.light} label={w('frame')} hint={w('frameHint')} onchange={(v) => (o.light = v)} /></dd>
      </div>
    </dl>
    {#if phase === 'on'}
      <div class="acts">
        {#if frozen}
          <button type="button" class="btn ink" onclick={letGo}><Play aria-hidden="true" />{w('live')}</button>
        {:else}
          <button type="button" class="btn ink" onclick={freeze}><Snowflake aria-hidden="true" />{w('freeze')}</button>
        {/if}
        <button type="button" class="btn" onclick={() => stop()}><Square aria-hidden="true" />{w('stop')}</button>
      </div>
      {#if resizeLabel}<p class="note m size" data-size={resizeLabel}>{resizeLabel}</p>{/if}
    {/if}
    <p class="note">{awake.note === 'denied' ? w('lockDenied') : canLock ? w('lockOn') : w('lockOff')}</p>
  </div>
</div>

<style>
  /* The glass: the camera's picture, dark around it. */
  .still {
    cursor: zoom-in;
  }

  .glass {
    position: relative;
    display: grid;
    place-items: center;
    overflow: hidden;
    border: 1px solid var(--ink);
    background: var(--sunk);
    aspect-ratio: 4 / 3;
    max-height: 72dvh;
    min-width: 0;
  }

  .glass.lit {
    border: clamp(16px, 4vw, 34px) solid var(--warm);
  }

  .glass video,
  .glass .still {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    transform-origin: center;
  }

  .glass.fit video,
  .glass.fit .still {
    object-fit: contain;
  }

  .glass video.gone {
    visibility: hidden;
  }

  .idle {
    display: grid;
    justify-items: center;
    gap: 12px;
    padding: 24px;
    text-align: center;
  }

  .idle :global(svg) {
    width: 32px;
    height: 32px;
    color: var(--ink-2);
  }

  .idle .note {
    max-width: 34ch;
  }

  .begin {
    min-height: 48px;
    font-size: 16px;
  }

  .slide {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 6ch;
    align-items: center;
    gap: 12px;
    width: 100%;
  }

  .slide .m {
    font-size: 13px;
    text-align: right;
  }

  .acts {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .acts .btn {
    min-height: 44px;
  }

  .size {
    color: var(--ink-2);
  }

  /* On a phone the mirror stands upright and takes most of the screen. */
  @media (max-width: 759px) {
    .glass {
      aspect-ratio: auto;
      height: min(64dvh, 560px);
    }
  }
</style>
