<!--
  The Cameras check: once the camera is allowed, every camera the browser lists (enumerateDevices),
  each with a live preview and the size it delivers, one at a time. The stream stops when another
  camera is picked and when the check closes.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import { Camera, Square } from '@lucide/svelte';
  import { words } from '../../lib/i18n.svelte.ts';
  import { openStream, stopStream, sizeOf, type StreamProblem } from '../mirror/camera.ts';

  interface Props {
    onresult: (detail: string) => void;
  }

  let { onresult }: Props = $props();

  const w = words({
    en: {
      how: 'Look at each camera’s picture: it should be sharp when you hold something at arm’s length, with no spots, cracks or a dark corner.',
      find: 'Find the cameras',
      finding: 'Asking for the camera…',
      camera: 'Camera {n}',
      show: 'Show',
      stop: 'Stop',
      live: 'Live picture: {name}',
      delivers: 'Delivers {w} × {h}',
      upTo: 'up to {w} × {h}',
      'count.one': '{n} camera',
      'count.other': '{n} cameras',
      denied: 'The camera wasn’t allowed. Allow it for this site in the browser’s settings, then try again.',
      none: 'No camera found.',
      busy: 'Another app is using the camera.',
      failed: 'The camera didn’t start.',
      unsupported: 'This browser can’t use a camera on this page.',
      nothing: 'Nothing is recorded: the picture stays on this screen.',
    },
    de: {
      how: 'Schau dir das Bild jeder Kamera an: es sollte scharf sein, wenn du etwas auf Armlänge hältst, ohne Flecken, Risse oder dunkle Ecke.',
      find: 'Kameras suchen',
      finding: 'Fragt nach der Kamera…',
      camera: 'Kamera {n}',
      show: 'Zeigen',
      stop: 'Stopp',
      live: 'Live-Bild: {name}',
      delivers: 'Liefert {w} × {h}',
      upTo: 'bis {w} × {h}',
      'count.one': '{n} Kamera',
      'count.other': '{n} Kameras',
      denied: 'Die Kamera wurde nicht erlaubt. Erlaub sie für diese Seite in den Browser-Einstellungen und versuch es noch mal.',
      none: 'Keine Kamera gefunden.',
      busy: 'Eine andere App benutzt die Kamera.',
      failed: 'Die Kamera ist nicht angegangen.',
      unsupported: 'Dieser Browser kann auf dieser Seite keine Kamera benutzen.',
      nothing: 'Nichts wird aufgenommen: das Bild bleibt auf diesem Bildschirm.',
    },
  });

  interface Cam {
    id: string;
    name: string;
    /** What it delivered when shown, and the most it says it can. */
    size?: { w: number; h: number };
    max?: { w: number; h: number };
  }

  let cams = $state<Cam[] | null>(null);
  let finding = $state(false);
  let problem = $state<StreamProblem | null>(null);
  let showing = $state<string | null>(null);
  let video = $state<HTMLVideoElement | null>(null);
  let stream: MediaStream | null = null;
  let tries = 0;

  function report() {
    if (!cams) return;
    const sized = cams.filter((c) => c.size).map((c) => `${c.name} ${c.size!.w} × ${c.size!.h}`);
    onresult([w('count', { n: cams.length }), ...sized].join(', '));
  }

  async function find() {
    finding = true;
    problem = null;
    // The labels and the full list come only once a camera is allowed.
    const got = await openStream({ video: true, audio: false });
    finding = false;
    if (!got.stream) {
      problem = got.problem;
      return;
    }
    stopStream(got.stream);
    const all = await navigator.mediaDevices.enumerateDevices().catch(() => [] as MediaDeviceInfo[]);
    cams = all.filter((d) => d.kind === 'videoinput').map((d, i) => ({ id: d.deviceId, name: d.label || w('camera', { n: i + 1 }) }));
    if (!cams.length) problem = 'none';
    report();
    if (cams.length) await show(cams[0].id);
  }

  async function show(id: string) {
    const n = ++tries;
    stopStream(stream);
    stream = null;
    showing = id;
    problem = null;
    const got = await openStream({ video: { deviceId: { exact: id }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
    if (n !== tries) return stopStream(got.stream);
    if (!got.stream) {
      problem = got.problem;
      showing = null;
      return;
    }
    stream = got.stream;
    await tick();
    if (!video || n !== tries) return;
    video.srcObject = stream;
    await video.play().catch(() => {});
    // The size it delivers, once the first frame is in.
    if (!video.videoWidth) await new Promise((r) => video?.addEventListener('loadedmetadata', r, { once: true }));
    const s = sizeOf(stream, video);
    const caps = stream.getVideoTracks()[0]?.getCapabilities?.();
    const cam = cams?.find((c) => c.id === id);
    if (cam && s) {
      cam.size = { w: s.width, h: s.height };
      const mw = caps?.width?.max;
      const mh = caps?.height?.max;
      if (mw && mh && (mw > s.width || mh > s.height)) cam.max = { w: mw, h: mh };
      report();
    }
  }

  function stop() {
    tries++;
    stopStream(stream);
    stream = null;
    if (video) video.srcObject = null;
    showing = null;
  }

  $effect(() => {
    const hide = () => document.visibilityState === 'hidden' && stop();
    document.addEventListener('visibilitychange', hide);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      stop();
    };
  });

  const current = $derived(cams?.find((c) => c.id === showing));
</script>

<p class="note">{w('how')}</p>
{#if !cams}
  <button type="button" class="btn ink find" disabled={finding} onclick={find}><Camera aria-hidden="true" />{w('find')}</button>
  {#if finding}<p class="note" aria-live="polite">{w('finding')}</p>{/if}
{:else}
  <ul class="cams">
    {#each cams as c, i (c.id || i)}
      <li class:on={showing === c.id}>
        <span class="name">{c.name}</span>
        <span class="m size" data-size={c.size ? `${c.size.w}x${c.size.h}` : ''}>{c.size ? w('delivers', c.size) : ''}{c.max ? ` · ${w('upTo', c.max)}` : ''}</span>
        {#if showing === c.id}
          <button type="button" class="btn small" onclick={stop}><Square aria-hidden="true" />{w('stop')}</button>
        {:else}
          <button type="button" class="btn small" onclick={() => show(c.id)}>{w('show')}</button>
        {/if}
      </li>
    {/each}
  </ul>
  {#if showing}
    <div class="view">
      <!-- svelte-ignore a11y_media_has_caption -->
      <video bind:this={video} playsinline muted autoplay aria-label={w('live', { name: current?.name ?? '' })}></video>
    </div>
  {/if}
  <p class="note">{w('nothing')}</p>
{/if}
{#if problem}<p class="note bad" role="alert">{w(problem)}</p>{/if}

<style>
  .find {
    justify-self: start;
    min-height: 44px;
  }

  .cams {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    border-top: 1px solid var(--rule);
  }

  .cams li {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 2px 12px;
    padding: 8px 0;
    border-bottom: 1px solid var(--rule);
  }

  .cams .name {
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .cams .size {
    grid-row: 2;
    color: var(--ink-2);
  }

  .cams .btn {
    grid-row: 1 / span 2;
    grid-column: 2;
    min-height: 40px;
  }

  .view {
    position: relative;
    aspect-ratio: 4 / 3;
    border: 1px solid var(--ink);
    background: var(--sunk);
    overflow: hidden;
  }

  .view video {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
</style>
