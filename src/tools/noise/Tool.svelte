<!--
  F-606 Noise. White, pink and brown noise and rain, made on this device: a seeded generator renders
  a long loop in a worker (its seam an equal-power crossfade, so it comes round without a click,
  every sound at the same loudness), and Web Audio plays it on repeat. Nothing plays until a tap;
  another sound crossfades in; the volume is remembered; a sleep timer fades the last 30 seconds out
  on the audio clock, so it ends on time even when the page is hidden. The lock screen and the
  media keys see what's playing (Media Session). Above it the sound's spectrum, measured from the
  same generator.
-->
<script lang="ts">
  import { Play, Square } from '@lucide/svelte';
  import Seg from '../../components/kit/Seg.svelte';
  import { words } from '../../lib/i18n.svelte.ts';
  import { shared } from '../../lib/settings.svelte.ts';
  import { formatNumber } from '../../lib/numbers.ts';
  import { remember } from '../../lib/memory.svelte.ts';
  import { unlockAudio } from '../../lib/sound.ts';
  import type { Item } from '../../lib/inbox.svelte.ts';
  import type { Tool } from '../../lib/catalog.ts';
  import { FADE_OUT, KINDS, LOOP_SECONDS, THIRDS, TIMERS, countdown, hertz, render, sleepPlan, slope, span, spectrum, thirds, volumeGain, type Kind } from './noise.ts';
  import type { Job } from './noise.worker.ts';

  let { tool: _tool, items: _items }: { tool: Tool; items: Item[] } = $props();

  const w = words({
    en: {
      sound: 'Sound',
      white: 'White',
      pink: 'Pink',
      brown: 'Brown',
      rain: 'Rain',
      whiteName: 'White noise',
      pinkName: 'Pink noise',
      brownName: 'Brown noise',
      rainName: 'Rain',
      whiteNote: 'Every frequency equally strong: a bright hiss that covers voices best.',
      pinkNote: 'Each octave as strong as the next: softer, like a waterfall.',
      brownNote: 'Deeper still: a rumble like surf or a train at night.',
      rainNote: 'Drops near and far over a steady patter.',
      play: 'Play',
      stop: 'Stop',
      volume: 'Volume',
      timer: 'Sleep timer',
      off: 'Off',
      timerNote: 'Minutes. The last 30 seconds fade out.',
      idle: 'Nothing plays until you tap Play.',
      making: 'Making the sound…',
      playing: 'Playing {name}.',
      stopsIn: 'Stops in',
      fading: 'Fading out.',
      ranOut: 'The sleep timer ran out.',
      noAudio: 'This browser can’t play sound made on the page.',
      spectrum: 'Spectrum',
      perOctave: '{n} dB an octave',
      flat: 'flat',
      mostly: 'most of it from {lo} to {hi}',
      loop: 'a {n}-second loop, made here',
      chart: '{name}: the spectrum, {slope}, from 31 Hz to 16 kHz.',
      album: 'Noise',
    },
    de: {
      sound: 'Klang',
      white: 'Weiß',
      pink: 'Rosa',
      brown: 'Braun',
      rain: 'Regen',
      whiteName: 'Weißes Rauschen',
      pinkName: 'Rosa Rauschen',
      brownName: 'Braunes Rauschen',
      rainName: 'Regen',
      whiteNote: 'Alle Frequenzen gleich stark: ein helles Zischen, das Stimmen am besten überdeckt.',
      pinkNote: 'Jede Oktave so stark wie die nächste: weicher, wie ein Wasserfall.',
      brownNote: 'Noch tiefer: ein Grollen wie Brandung oder ein Zug in der Nacht.',
      rainNote: 'Tropfen nah und fern über einem gleichmäßigen Prasseln.',
      play: 'Abspielen',
      stop: 'Stopp',
      volume: 'Lautstärke',
      timer: 'Einschlaf-Timer',
      off: 'Aus',
      timerNote: 'Minuten. Die letzten 30 Sekunden blenden aus.',
      idle: 'Nichts spielt, bis du auf Abspielen tippst.',
      making: 'Der Klang entsteht…',
      playing: '{name} spielt.',
      stopsIn: 'Stoppt in',
      fading: 'Blendet aus.',
      ranOut: 'Der Einschlaf-Timer ist abgelaufen.',
      noAudio: 'Dieser Browser kann auf der Seite erzeugten Klang nicht abspielen.',
      spectrum: 'Spektrum',
      perOctave: '{n} dB pro Oktave',
      flat: 'flach',
      mostly: 'das meiste von {lo} bis {hi}',
      loop: 'eine {n}-Sekunden-Schleife, hier erzeugt',
      chart: '{name}: das Spektrum, {slope}, von 31 Hz bis 16 kHz.',
      album: 'Rauschen',
    },
  });

  const o = remember('noise', { kind: 'pink' as Kind, volume: 60, timer: 0 as number });
  const kind = $derived<Kind>(KINDS.includes(o.kind) ? o.kind : 'pink');
  const timer = $derived<number>((TIMERS as readonly number[]).includes(o.timer) ? o.timer : 0);
  const volume = $derived(Number.isFinite(o.volume) ? Math.max(0, Math.min(100, Math.round(o.volume))) : 60);
  const nameOf = (k: Kind) => w(`${k}Name`);

  // ── The picture: the spectrum of a few seconds from the same generator ─────────────────

  const LOW = Math.log2(THIRDS[0]);
  const HIGH = Math.log2(THIRDS[THIRDS.length - 1]);
  const RANGE = 60;
  const xOf = (hz: number) => ((Math.log2(hz) - LOW) / (HIGH - LOW)) * 100;
  const shapes = new Map<Kind, { bands: number[]; slope: number }>();
  function shapeOf(k: Kind) {
    let s = shapes.get(k);
    if (!s) {
      const [x] = render(k, 48000, 3, 7);
      const sp = spectrum(x, 48000);
      s = { bands: thirds(sp), slope: slope(sp) };
      shapes.set(k, s);
    }
    return s;
  }
  const shape = $derived(shapeOf(kind));
  const line = $derived.by(() => {
    const top = Math.max(...shape.bands);
    return shape.bands.map((d, i) => `${xOf(THIRDS[i]).toFixed(2)},${(Math.min(1, (top - d) / RANGE) * 100).toFixed(2)}`).join(' ');
  });
  const mark = $derived(shared.decimal);
  const slopeText = $derived.by(() => {
    const n = Math.round(shape.slope * 2) / 2;
    if (kind === 'rain') {
      const [lo, hi] = span(shape.bands);
      const m = mark === 'comma' ? ',' : '.';
      return w('mostly', { lo: hertz(lo, m), hi: hertz(hi, m) });
    }
    return kind === 'white' || n === 0 ? w('flat') : w('perOctave', { n: `${n < 0 ? '−' : '+'}${formatNumber(Math.abs(n), mark, { min: 1, max: 1 })}` });
  });

  // ── The sound ─────────────────────────────────────────────────────────────────────────

  interface Voice {
    src: AudioBufferSourceNode;
    gain: GainNode;
    kind: Kind;
  }

  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let voice: Voice | null = null;
  let worker: Worker | null = null;
  let jobs = 0;
  const waiting = new Map<number, (channels: Float32Array[]) => void>();
  const loops = new Map<string, AudioBuffer>();

  let phase = $state<'off' | 'making' | 'on'>('off');
  let problem = $state('');
  let ranOut = $state(false);
  /** When the sleep timer ends, on the audio clock; 0 without one. */
  let endsAt = $state(0);
  let left = $state(0);
  let tick = 0;
  /** Bumped by every stop and change: a loop that arrives late for a sound no longer wanted is dropped. */
  let generation = 0;

  function loopFor(k: Kind, c: AudioContext): Promise<AudioBuffer> {
    const key = `${k}@${c.sampleRate}`;
    const have = loops.get(key);
    if (have) return Promise.resolve(have);
    worker ??= new Worker(new URL('./noise.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ id: number; channels: Float32Array[] }>) => {
      waiting.get(e.data.id)?.(e.data.channels);
      waiting.delete(e.data.id);
    };
    const id = ++jobs;
    return new Promise((resolve) => {
      waiting.set(id, (channels) => {
        const buffer = c.createBuffer(2, channels[0].length, c.sampleRate);
        channels.forEach((x, i) => buffer.copyToChannel(x as Float32Array<ArrayBuffer>, i));
        // Two loops at most: the one playing and the one coming in.
        for (const old of loops.keys()) if (!old.startsWith(`${voice?.kind}@`)) loops.delete(old);
        loops.set(key, buffer);
        resolve(buffer);
      });
      worker!.postMessage({ id, kind: k, rate: c.sampleRate } satisfies Job);
    });
  }

  /** Equal-power curves for a crossfade of uncorrelated sounds. */
  const curve = (up: boolean) => Float32Array.from({ length: 64 }, (_, i) => (up ? Math.sin : Math.cos)(((i / 63) * Math.PI) / 2));
  const XFADE = 1.2;

  function startVoice(buffer: AudioBuffer, k: Kind, fade: boolean): Voice {
    const c = ctx!;
    const src = c.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const gain = c.createGain();
    const now = c.currentTime;
    if (fade) {
      gain.gain.setValueAtTime(0, now);
      gain.gain.setValueCurveAtTime(curve(true), now, XFADE);
    }
    src.connect(gain).connect(master!);
    src.start(now);
    return { src, gain, kind: k };
  }

  function endVoice(v: Voice, fade: number) {
    const c = ctx!;
    const now = c.currentTime;
    if (fade > 0) {
      v.gain.gain.cancelScheduledValues(now);
      v.gain.gain.setValueAtTime(v.gain.gain.value, now);
      if (fade >= XFADE) v.gain.gain.setValueCurveAtTime(curve(false).map((g) => g * v.gain.gain.value), now, fade);
      else v.gain.gain.linearRampToValueAtTime(0, now + fade);
    }
    v.src.stop(now + fade + 0.02);
    v.src.onended = () => {
      v.src.disconnect();
      v.gain.disconnect();
    };
  }

  /** The level: the volume, and the sleep timer's fade to silence, both on the audio clock. */
  function level(ramp = 0.08) {
    if (!ctx || !master) return;
    const g = master.gain;
    const now = ctx.currentTime;
    const v = volumeGain(volume);
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    if (!endsAt) {
      g.linearRampToValueAtTime(v, now + ramp);
      return;
    }
    const fadeFrom = endsAt - FADE_OUT;
    if (now + ramp >= fadeFrom) {
      // Already fading: on from where the fade would be.
      g.linearRampToValueAtTime((v * Math.max(0, endsAt - now - ramp)) / FADE_OUT, now + ramp);
    } else {
      g.linearRampToValueAtTime(v, now + ramp);
      g.setValueAtTime(v, fadeFrom);
    }
    g.linearRampToValueAtTime(0, endsAt);
  }

  function armTimer() {
    clearInterval(tick);
    const plan = ctx && timer ? sleepPlan(ctx.currentTime, timer) : null;
    endsAt = plan ? plan.end : 0;
    left = plan ? plan.end - ctx!.currentTime : 0;
    if (plan) tick = window.setInterval(countDown, 250);
  }

  function countDown() {
    if (!ctx || !endsAt) return;
    left = endsAt - ctx.currentTime;
    if (left <= 0) {
      stop(0);
      ranOut = true;
    }
  }

  async function play() {
    if (phase !== 'off') return stop();
    problem = '';
    ranOut = false;
    // From the tap: iOS starts sound only from one, and plays it with the ring switch off.
    const c = unlockAudio({ playback: true });
    if (!c) {
      problem = w('noAudio');
      return;
    }
    ctx = c;
    const mine = ++generation;
    phase = 'making';
    const k = kind;
    const buffer = await loopFor(k, c);
    if (mine !== generation) return;
    if (c.state !== 'running') await c.resume().catch(() => undefined);
    if (!master) {
      master = c.createGain();
      master.connect(c.destination);
    }
    master.gain.cancelScheduledValues(c.currentTime);
    master.gain.setValueAtTime(0, c.currentTime);
    voice = startVoice(buffer, k, false);
    phase = 'on';
    armTimer();
    // A soft start.
    level(0.6);
    session('playing');
    // Another sound picked while this one was made: it comes in now.
    if (kind !== k) void change(kind);
  }

  function stop(fade = 0.25) {
    generation++;
    clearInterval(tick);
    if (voice && ctx) endVoice(voice, fade);
    voice = null;
    endsAt = 0;
    phase = 'off';
    session('paused');
  }

  /** Another sound while one plays: it crossfades in. */
  async function change(k: Kind) {
    o.kind = k;
    if (phase !== 'on' || !ctx || voice?.kind === k) return;
    const mine = ++generation;
    const buffer = await loopFor(k, ctx);
    if (mine !== generation || phase !== 'on' || !voice) return;
    const old = voice;
    voice = startVoice(buffer, k, true);
    endVoice(old, XFADE);
    session('playing');
  }

  function setTimer(minutes: number) {
    o.timer = minutes;
    ranOut = false;
    if (phase !== 'on') return;
    armTimer();
    level();
  }

  function setVolume(v: number) {
    o.volume = v;
    level();
  }

  // ── Media Session: the lock screen and the media keys ─────────────────────────────────

  function session(state: 'playing' | 'paused' | 'none') {
    const ms = navigator.mediaSession;
    if (!ms) return;
    try {
      if (state === 'none') {
        ms.metadata = null;
        for (const a of ['play', 'pause', 'stop'] as MediaSessionAction[]) ms.setActionHandler(a, null);
        ms.playbackState = 'none';
        return;
      }
      if (typeof MediaMetadata !== 'undefined') {
        ms.metadata = new MediaMetadata({
          title: nameOf(voice?.kind ?? kind),
          artist: 'Fundus',
          album: w('album'),
          artwork: [
            { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          ],
        });
      }
      ms.playbackState = state;
      ms.setActionHandler('play', () => {
        if (phase === 'off') void play();
      });
      ms.setActionHandler('pause', () => {
        if (phase !== 'off') stop();
      });
      ms.setActionHandler('stop', () => {
        if (phase !== 'off') stop();
      });
    } catch {
      // An action this browser doesn't know: the others still work.
    }
  }

  // The sound stops when the tool closes (not when the page hides: that's what a sleep timer is for).
  $effect(() => () => {
    generation++;
    clearInterval(tick);
    if (voice && ctx) endVoice(voice, 0.05);
    voice = null;
    master?.disconnect();
    master = null;
    worker?.terminate();
    worker = null;
    waiting.clear();
    loops.clear();
    session('none');
  });

  const status = $derived(problem || (phase === 'making' ? w('making') : phase === 'on' ? w('playing', { name: nameOf(kind) }) : ranOut ? w('ranOut') : w('idle')));
</script>

<div class="cols noise">
  <section class="stack" aria-labelledby="no-sound">
    <h2 class="sr" id="no-sound">{nameOf(kind)}</h2>
    <figure class="plate">
      <div class="frame chart" role="img" aria-label={w('chart', { name: nameOf(kind), slope: slopeText })} data-slope={shape.slope.toFixed(2)}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {#each [20, 40, 60, 80] as y (y)}<line class="grid" x1="0" x2="100" y1={y} y2={y} />{/each}
          {#each [100, 1000, 10000] as hz (hz)}<line class="grid" x1={xOf(hz)} x2={xOf(hz)} y1="0" y2="100" />{/each}
          <polyline class="curve" points={line} />
        </svg>
        <span class="tag" style:--x={xOf(100)}>100</span>
        <span class="tag" style:--x={xOf(1000)}>1k</span>
        <span class="tag" style:--x={xOf(10000)}>10k Hz</span>
      </div>
      <figcaption><span>{w('spectrum')}</span><code>{slopeText}</code><span>{w('loop', { n: LOOP_SECONDS[kind] })}</span></figcaption>
    </figure>

    <button type="button" class="btn main" class:ink={phase === 'off'} aria-pressed={phase !== 'off'} onclick={play}>
      {#if phase === 'off'}<Play aria-hidden="true" />{w('play')}{:else}<Square aria-hidden="true" />{w('stop')}{/if}
    </button>
    <p class="state" class:bad={!!problem} data-phase={phase}>
      <span role="status">{status}</span>
      {#if phase === 'on' && endsAt}
        {#if left > FADE_OUT}
          <span>{w('stopsIn')} <b class="hl" data-left={Math.ceil(left)}>{countdown(left)}</b></span>
        {:else}
          <span data-left={Math.ceil(left)}>{w('fading')}</span>
        {/if}
      {/if}
    </p>
  </section>

  <dl class="spec">
    <div>
      <dt>{w('sound')}</dt>
      <dd>
        <Seg label={w('sound')} value={kind} options={KINDS.map((k) => ({ value: k, label: w(k) }))} onchange={(v) => void change(v)} />
        <span class="note">{w(`${kind}Note`)}</span>
      </dd>
    </div>
    <div>
      <dt>{w('volume')}</dt>
      <dd class="vol">
        <input class="range" type="range" aria-label={w('volume')} min="0" max="100" step="1" value={volume} oninput={(e) => setVolume(Number(e.currentTarget.value))} />
        <output class="pct" data-volume={volume}>{volume} %</output>
      </dd>
    </div>
    <div>
      <dt>{w('timer')}</dt>
      <dd>
        <Seg label={w('timer')} value={timer} options={TIMERS.map((m) => ({ value: m as number, label: m ? String(m) : w('off') }))} onchange={setTimer} />
        <span class="note">{w('timerNote')}</span>
      </dd>
    </div>
  </dl>
</div>

<style>
  .noise {
    align-items: start;
  }

  .chart {
    position: relative;
    display: block;
    height: 170px;
    min-height: 0;
    padding: 12px 12px 26px;
    background: var(--card);
  }

  .chart svg {
    display: block;
    width: 100%;
    height: 100%;
    overflow: visible;
  }

  .grid {
    stroke: var(--rule);
    stroke-width: 1px;
    vector-effect: non-scaling-stroke;
  }

  .curve {
    fill: none;
    stroke: var(--ink);
    stroke-width: 2px;
    stroke-linejoin: round;
    vector-effect: non-scaling-stroke;
  }

  /* The frequency marks under the plot: the plot spans the frame less its padding. */
  .tag {
    position: absolute;
    bottom: 6px;
    left: calc(12px + (100% - 24px) * var(--x) / 100);
    translate: -50% 0;
    font: 500 10px/1 var(--mono);
    color: var(--ink-2);
    white-space: nowrap;
  }

  .main {
    width: 100%;
    min-height: 56px;
    font-size: 18px;
    font-weight: 800;
  }

  .main :global(svg) {
    width: 20px;
    height: 20px;
  }

  .state {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 10px;
    align-items: baseline;
    min-height: 24px;
    font-size: 14px;
    color: var(--ink-2);
  }

  .state b {
    font-family: var(--mono);
    font-size: 16px;
    font-variant-numeric: tabular-nums;
    padding: 0 4px;
  }

  .state.bad {
    color: var(--bad);
  }

  .vol {
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    justify-items: stretch;
    gap: 12px;
  }

  .pct {
    min-width: 5ch;
    text-align: right;
    font-family: var(--mono);
    font-size: 14px;
    font-variant-numeric: tabular-nums;
  }

  .range {
    -webkit-appearance: none;
    appearance: none;
    width: 100%;
    min-width: 0;
    height: 40px;
    margin: 0;
    background: transparent;
  }

  .range::-webkit-slider-runnable-track {
    height: 2px;
    background: var(--ink);
  }

  .range::-webkit-slider-thumb {
    -webkit-appearance: none;
    width: 20px;
    height: 20px;
    margin-top: -9px;
    background: var(--card);
    border: 1.5px solid var(--ink);
    border-radius: 0;
  }

  .range::-moz-range-track {
    height: 2px;
    background: var(--ink);
  }

  .range::-moz-range-thumb {
    width: 18px;
    height: 18px;
    background: var(--card);
    border: 1.5px solid var(--ink);
    border-radius: 0;
  }

  .range:focus-visible {
    outline: 2px solid var(--ink);
    outline-offset: 2px;
  }
</style>
