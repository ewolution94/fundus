<!--
  The Microphone check: five seconds recorded into memory (MediaRecorder) with a level meter, then
  played back. The microphone is let go as soon as the five seconds are over; the recording lives in
  this page only and goes when the check closes. Nothing is stored.
-->
<script lang="ts">
  import { Mic, Play, Square } from '@lucide/svelte';
  import { words } from '../../lib/i18n.svelte.ts';
  import { formatNumber } from '../../lib/numbers.ts';
  import { shared } from '../../lib/settings.svelte.ts';
  import { unlockAudio } from '../../lib/sound.ts';
  import { openStream, stopStream, type StreamProblem } from '../mirror/camera.ts';
  import { rmsDb, meterOf } from './devicetest.ts';

  interface Props {
    onresult: (detail: string) => void;
  }

  let { onresult }: Props = $props();

  const SECONDS = 5;

  const w = words({
    en: {
      how: 'Speak normally for five seconds, then listen: your voice should come back clear, without crackles or dropouts.',
      record: 'Record 5 seconds',
      again: 'Record again',
      recording: 'Recording… {s} s',
      play: 'Play it back',
      stop: 'Stop',
      level: 'Level',
      loudest: 'loudest {db} dB',
      kept: 'Kept in this page only: it goes when you close the check.',
      noRecorder: 'This browser can show the level but can’t record: only the meter runs.',
      denied: 'The microphone wasn’t allowed. Allow it for this site in the browser’s settings, then try again.',
      none: 'No microphone found.',
      busy: 'Another app is using the microphone.',
      failed: 'The microphone didn’t start.',
      unsupported: 'This browser can’t use a microphone on this page.',
      result: 'recorded and played back, loudest {db} dB',
      heard: 'loudest {db} dB',
    },
    de: {
      how: 'Sprich fünf Sekunden ganz normal, dann hör zu: deine Stimme sollte klar zurückkommen, ohne Knistern oder Aussetzer.',
      record: '5 Sekunden aufnehmen',
      again: 'Noch mal aufnehmen',
      recording: 'Nimmt auf… {s} s',
      play: 'Abspielen',
      stop: 'Stopp',
      level: 'Pegel',
      loudest: 'am lautesten {db} dB',
      kept: 'Nur in dieser Seite: es geht, wenn du den Test schließt.',
      noRecorder: 'Dieser Browser zeigt den Pegel, kann aber nicht aufnehmen: nur die Anzeige läuft.',
      denied: 'Das Mikrofon wurde nicht erlaubt. Erlaub es für diese Seite in den Browser-Einstellungen und versuch es noch mal.',
      none: 'Kein Mikrofon gefunden.',
      busy: 'Eine andere App benutzt das Mikrofon.',
      failed: 'Das Mikrofon ist nicht angegangen.',
      unsupported: 'Dieser Browser kann auf dieser Seite kein Mikrofon benutzen.',
      result: 'aufgenommen und abgespielt, am lautesten {db} dB',
      heard: 'am lautesten {db} dB',
    },
  });

  let phase = $state<'idle' | 'recording' | 'ready' | 'playing'>('idle');
  let problem = $state<StreamProblem | null>(null);
  let left = $state(SECONDS);
  let level = $state(0);
  let peak = $state(-Infinity);
  let size = $state(0);
  let noRecorder = $state(false);

  let stream: MediaStream | null = null;
  let recorder: MediaRecorder | null = null;
  let source: MediaStreamAudioSourceNode | null = null;
  let analyser: AnalyserNode | null = null;
  let frame = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let url = '';
  let audio: HTMLAudioElement | null = null;
  let chunks: Blob[] = [];
  let tries = 0;

  const mark = $derived(shared.decimal);
  const dbText = (db: number) => (Number.isFinite(db) ? formatNumber(Math.round(db), mark, { max: 0 }) : '–');

  async function record() {
    if (phase === 'recording') return;
    const id = ++tries;
    stopPlaying();
    forget();
    problem = null;
    // The audio context from the tap, before anything is awaited (iOS).
    const ctx = unlockAudio();
    const got = await openStream({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, video: false });
    if (id !== tries) return stopStream(got.stream);
    if (!got.stream) {
      problem = got.problem;
      return;
    }
    stream = got.stream;
    peak = -Infinity;
    level = 0;
    left = SECONDS;
    phase = 'recording';

    if (ctx) {
      source = ctx.createMediaStreamSource(stream);
      analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      source.connect(analyser);
      const buf = new Float32Array(analyser.fftSize);
      const started = performance.now();
      const loop = () => {
        if (!analyser) return;
        analyser.getFloatTimeDomainData(buf);
        const db = rmsDb(buf);
        level = meterOf(db);
        if (db > peak) peak = db;
        left = Math.max(0, Math.ceil(SECONDS - (performance.now() - started) / 1000));
        frame = requestAnimationFrame(loop);
      };
      frame = requestAnimationFrame(loop);
    }

    noRecorder = typeof MediaRecorder === 'undefined';
    chunks = [];
    if (!noRecorder) {
      try {
        recorder = new MediaRecorder(stream);
        recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
        recorder.onstop = () => {
          const blob = new Blob(chunks, { type: recorder?.mimeType || chunks[0]?.type || 'audio/webm' });
          chunks = [];
          recorder = null;
          if (id !== tries || !blob.size) return;
          size = blob.size;
          url = URL.createObjectURL(blob);
          phase = 'ready';
          onresult(w('heard', { db: dbText(peak) }));
        };
        recorder.start(250);
      } catch {
        recorder = null;
        noRecorder = true;
      }
    }
    timer = setTimeout(finish, SECONDS * 1000);
  }

  /** The five seconds are over: the microphone goes at once. */
  function finish() {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    source?.disconnect();
    source = null;
    analyser = null;
    level = 0;
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    else {
      phase = 'idle';
      if (Number.isFinite(peak)) onresult(w('heard', { db: dbText(peak) }));
    }
    stopStream(stream);
    stream = null;
  }

  function play() {
    if (!url) return;
    stopPlaying();
    audio = new Audio(url);
    audio.onended = () => {
      if (phase === 'playing') phase = 'ready';
      onresult(w('result', { db: dbText(peak) }));
    };
    phase = 'playing';
    void audio.play().catch(() => (phase = 'ready'));
  }

  function stopPlaying() {
    if (audio) {
      audio.pause();
      // Not src = '': that would load the page's own address as sound.
      audio.removeAttribute('src');
      audio.load();
      audio = null;
    }
    if (phase === 'playing') phase = 'ready';
  }

  /** The recording goes. */
  function forget() {
    if (url) URL.revokeObjectURL(url);
    url = '';
    size = 0;
  }

  $effect(() => () => {
    tries++;
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    source?.disconnect();
    if (recorder && recorder.state !== 'inactive') {
      recorder.onstop = null;
      recorder.stop();
    }
    stopStream(stream);
    stopPlaying();
    forget();
  });
</script>

<p class="note">{w('how')}</p>
<div class="acts">
  <button type="button" class="btn" class:ink={phase !== 'ready' && phase !== 'playing'} disabled={phase === 'recording'} onclick={record}><Mic aria-hidden="true" />{size ? w('again') : w('record')}</button>
  {#if phase === 'ready' || phase === 'playing'}
    {#if phase === 'playing'}
      <button type="button" class="btn ink" onclick={stopPlaying}><Square aria-hidden="true" />{w('stop')}</button>
    {:else}
      <button type="button" class="btn ink" onclick={play}><Play aria-hidden="true" />{w('play')}</button>
    {/if}
  {/if}
</div>
<div class="meter" aria-hidden="true"><i style:transform="scaleX({level})"></i></div>
<p class="note" aria-live="polite" data-peak={Number.isFinite(peak) ? Math.round(peak) : ''} data-size={size}>
  {#if phase === 'recording'}{w('recording', { s: left })}{:else if Number.isFinite(peak)}{w('level')}: {w('loudest', { db: dbText(peak) })}{/if}
</p>
{#if size}<p class="note">{w('kept')}</p>{/if}
{#if noRecorder}<p class="note">{w('noRecorder')}</p>{/if}
{#if problem}<p class="note bad" role="alert">{w(problem)}</p>{/if}

<style>
  .acts {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .acts .btn {
    min-height: 44px;
  }

  .meter {
    height: 10px;
    border: 1px solid var(--ink);
    background: var(--sunk);
    overflow: hidden;
  }

  /* The level: the one mark here. */
  .meter i {
    display: block;
    height: 100%;
    background: var(--mark);
    transform-origin: left;
    transition: transform 60ms linear;
  }

  @media (prefers-reduced-motion: reduce) {
    .meter i {
      transition: none;
    }
  }
</style>
