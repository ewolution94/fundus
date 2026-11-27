<!--
  F-803 Spirit level: the tilt sensor (DeviceOrientationEvent's beta and gamma) as a bubble in a
  circle when the phone lies flat, and as a bar when it stands on an edge; which one from the angles,
  or chosen. Degrees to one decimal and the slope in percent. Calibrate makes "here" zero on this
  device (kept as an option); Hold keeps the reading while the phone is picked up. iOS asks for the
  sensor from a tap; a computer without one is told so plainly. The screen stays on while the sensor
  reads.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { Pause, Play, Crosshair, RotateCcw } from '@lucide/svelte';
  import Seg from '../../components/kit/Seg.svelte';
  import { words } from '../../lib/i18n.svelte.ts';
  import { remember } from '../../lib/memory.svelte.ts';
  import { formatNumber } from '../../lib/numbers.ts';
  import { shared } from '../../lib/settings.svelte.ts';
  import { Awake } from '../../lib/awake.svelte.ts';
  import { upVector, toScreen, flatAngles, tiltOf, edgeAngle, surfaceOf, smooth, slopePercent, bubbleAt, tenth, type Vec, type Surface, type Down } from './level.ts';

  const w = words({
    en: {
      face: 'Spirit level',
      surface: 'Lying',
      auto: 'Auto',
      flat: 'Flat',
      edge: 'On its edge',
      reading: 'Reading',
      across: 'Across {a}°',
      along: 'Along {a}°',
      slope: '{p} % slope',
      level: 'Level',
      calibrate: 'Calibrate',
      calibrated: 'Calibrated on this device',
      notCalibrated: 'Not calibrated: the sensor as it comes',
      reset: 'Forget the calibration',
      calHint: 'Lay it on something you know is level and tap Calibrate: that becomes zero, on this device only.',
      hold: 'Hold',
      release: 'Go on',
      held: 'Held: the reading stays while you pick it up.',
      starting: 'Waiting for the tilt sensor…',
      ask: 'Use the tilt sensor',
      askHint: 'The browser asks before a page may read how the phone is tilted.',
      denied: 'The tilt sensor wasn’t allowed. Allow motion and orientation access for this site in the browser’s settings, then reload.',
      none: 'No tilt sensor here: a computer has none. Open this page on a phone or a tablet.',
      leftHigher: 'Left side higher',
      rightHigher: 'Right side higher',
      topHigher: 'Top higher',
      bottomHigher: 'Bottom higher',
      said: '{a} degrees',
      lockOn: 'The screen stays on while the level is in use.',
      lockOff: 'This browser can’t keep the screen on: keep it awake yourself.',
      lockDenied: 'The browser didn’t let the screen stay on: keep it awake yourself.',
    },
    de: {
      face: 'Wasserwaage',
      surface: 'Liegt',
      auto: 'Automatisch',
      flat: 'Flach',
      edge: 'Hochkant',
      reading: 'Messung',
      across: 'Quer {a}°',
      along: 'Längs {a}°',
      slope: '{p} % Gefälle',
      level: 'Gerade',
      calibrate: 'Kalibrieren',
      calibrated: 'Auf diesem Gerät kalibriert',
      notCalibrated: 'Nicht kalibriert: der Sensor, wie er ist',
      reset: 'Kalibrierung vergessen',
      calHint: 'Leg es auf etwas, das sicher gerade ist, und tipp auf Kalibrieren: das wird null, nur auf diesem Gerät.',
      hold: 'Halten',
      release: 'Weiter',
      held: 'Gehalten: die Messung bleibt, während du es hochnimmst.',
      starting: 'Warte auf den Neigungssensor…',
      ask: 'Neigungssensor benutzen',
      askHint: 'Der Browser fragt, bevor eine Seite lesen darf, wie das Handy geneigt ist.',
      denied: 'Der Neigungssensor wurde nicht erlaubt. Erlaub Bewegung und Ausrichtung für diese Seite in den Browser-Einstellungen und lade neu.',
      none: 'Hier gibt es keinen Neigungssensor: ein Computer hat keinen. Öffne die Seite auf einem Handy oder Tablet.',
      leftHigher: 'Links höher',
      rightHigher: 'Rechts höher',
      topHigher: 'Oben höher',
      bottomHigher: 'Unten höher',
      said: '{a} Grad',
      lockOn: 'Der Bildschirm bleibt an, solange die Wasserwaage misst.',
      lockOff: 'Dieser Browser kann den Bildschirm nicht anlassen: halt ihn selbst wach.',
      lockDenied: 'Der Browser hat den Bildschirm nicht anlassen wollen: halt ihn selbst wach.',
    },
  });

  // The way it lies and the calibration are kept (the calibration belongs to this device's sensor).
  const o = remember('level', { surface: 'auto' as 'auto' | Surface, cal: { x: 0, y: 0, e0: 0, e90: 0, e180: 0, e270: 0 } });
  untrack(() => {
    if (!['auto', 'flat', 'edge'].includes(o.surface)) o.surface = 'auto';
    const c = o.cal as Record<string, unknown>;
    for (const k of ['x', 'y', 'e0', 'e90', 'e180', 'e270']) if (typeof c[k] !== 'number' || !Number.isFinite(c[k])) c[k] = 0;
  });

  type Sensor = 'starting' | 'ask' | 'live' | 'none' | 'denied';
  let sensor = $state<Sensor>('starting');
  let u = $state<Vec | null>(null);
  let auto = $state<Surface>('flat');

  interface Reading {
    surface: Surface;
    /** Flat: the whole tilt; on an edge: the turn from level. Degrees, calibrated. */
    value: number;
    x: number;
    y: number;
    down: Down;
  }

  const surface = $derived(o.surface === 'auto' ? auto : o.surface);

  const live = $derived.by((): Reading | null => {
    if (!u) return null;
    if (surface === 'flat') {
      const a = flatAngles(u);
      const x = a.x - o.cal.x;
      const y = a.y - o.cal.y;
      return { surface, value: tiltOf(x, y), x, y, down: 0 };
    }
    const e = edgeAngle(u);
    return { surface, value: e.angle - o.cal[`e${e.down}`], x: 0, y: 0, down: e.down };
  });

  let held = $state<Reading | null>(null);
  const shown = $derived(held ?? live);

  const mark = $derived(shared.decimal);
  const deg = (v: number) => formatNumber(Math.abs(tenth(v)), mark, { min: 1, max: 1 });
  const isLevel = $derived(shown ? Math.abs(tenth(shown.value)) <= 0.1 && (shown.surface === 'edge' || (Math.abs(tenth(shown.x)) <= 0.1 && Math.abs(tenth(shown.y)) <= 0.1)) : false);
  const calibrated = $derived(Object.values(o.cal).some((v) => v !== 0));

  /** Which side is up, in words, for the bar. */
  const higher = $derived.by(() => {
    if (!shown || isLevel) return '';
    if (shown.surface === 'edge') return shown.value > 0 ? w('rightHigher') : w('leftHigher');
    return Math.abs(shown.x) >= Math.abs(shown.y) ? (shown.x > 0 ? w('rightHigher') : w('leftHigher')) : shown.y > 0 ? w('topHigher') : w('bottomHigher');
  });

  // Where the bubble is drawn: the rim is 10°.
  const FULL = 10;
  const bubble = $derived(shown && shown.surface === 'flat' ? bubbleAt(shown.x, shown.y, FULL) : { x: 0, y: 0 });
  const barAt = $derived(shown && shown.surface === 'edge' ? Math.max(-1, Math.min(1, shown.value / FULL)) : 0);

  function screenAngle(): number {
    const a = screen.orientation?.angle ?? (window as unknown as { orientation?: number }).orientation;
    return typeof a === 'number' && Number.isFinite(a) ? a : 0;
  }

  function onOrient(e: DeviceOrientationEvent) {
    if (typeof e.beta !== 'number' || typeof e.gamma !== 'number' || !Number.isFinite(e.beta) || !Number.isFinite(e.gamma)) return;
    sensor = 'live';
    const next = smooth(u, toScreen(upVector(e.beta, e.gamma), screenAngle()));
    u = next;
    auto = surfaceOf(next, auto);
  }

  let listening = false;
  let noneTimer: ReturnType<typeof setTimeout> | undefined;

  function listen() {
    if (listening) return;
    listening = true;
    addEventListener('deviceorientation', onOrient);
    clearTimeout(noneTimer);
    // A computer has no sensor: nothing comes (Chromium sends one event with nothing in it).
    noneTimer = setTimeout(() => {
      if (sensor === 'starting') sensor = 'none';
    }, 2000);
  }

  type Asking = { requestPermission?: () => Promise<'granted' | 'denied'> };
  const Orientation = typeof DeviceOrientationEvent === 'undefined' ? null : (DeviceOrientationEvent as unknown as Asking);

  /** iOS: asked from a tap, and only counted once it has answered. */
  async function ask() {
    try {
      const answer = await Orientation?.requestPermission?.();
      if (answer === 'granted') {
        sensor = 'starting';
        listen();
      } else sensor = 'denied';
    } catch {
      sensor = 'denied';
    }
  }

  $effect(() => {
    if (!Orientation) {
      sensor = 'none';
      return;
    }
    if (typeof Orientation.requestPermission === 'function') {
      // Already answered, or a browser that needs no tap: this resolves at once. Otherwise it's a tap.
      Orientation.requestPermission()
        .then((answer) => {
          if (answer === 'granted') listen();
          else sensor = 'ask';
        })
        .catch(() => (sensor = 'ask'));
    } else listen();
    return () => {
      removeEventListener('deviceorientation', onOrient);
      clearTimeout(noneTimer);
      listening = false;
    };
  });

  // The screen stays on while the sensor reads (asked again when the page shows again), and lets go
  // when the tool closes.
  const awake = new Awake();
  const canLock = typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  $effect(() => {
    void awake.set(sensor === 'live');
  });
  $effect(() => () => awake.destroy());

  function calibrate() {
    if (!u) return;
    held = null;
    if (surface === 'flat') {
      const a = flatAngles(u);
      o.cal = { ...o.cal, x: a.x, y: a.y };
    } else {
      const e = edgeAngle(u);
      o.cal = { ...o.cal, [`e${e.down}`]: e.angle };
    }
  }

  function forget() {
    o.cal = { x: 0, y: 0, e0: 0, e90: 0, e180: 0, e270: 0 };
  }

  function hold() {
    held = held ? null : live;
  }

  const ready = $derived(sensor === 'live' && !!live);
  const said = $derived(held ? w('said', { a: deg(held.value) }) : '');
</script>

<div class="cols">
  <div class="stack">
    <figure class="face" class:off={!ready} class:on={isLevel} data-surface={surface}>
      <svg viewBox="-100 -100 200 200" role="img" aria-label={shown ? `${w('face')}: ${deg(shown.value)}°` : w('face')}>
        {#if surface === 'flat'}
          <circle class="rim" r="90" />
          <circle class="ring" r="45" />
          <path class="cross" d="M-90 0H90M0 -90V90" />
          <circle class="target" r="17" />
          <circle class="bubble" cx={bubble.x * 74} cy={-bubble.y * 74} r="13" />
        {:else}
          <g transform="rotate({shown?.down ?? 0})">
            <rect class="rim" x="-88" y="-18" width="176" height="36" rx="18" />
            <path class="cross" d="M-20 -26V26M20 -26V26" />
            <circle class="bubble" cx={barAt * 66} cy="0" r="13" />
          </g>
        {/if}
      </svg>
      <figcaption>
        {#if shown}
          <b class="deg" data-deg={tenth(shown.value)}>{deg(shown.value)}°</b>
          <span class="m">{isLevel ? w('level') : higher}</span>
        {:else}
          <b class="deg">–</b>
        {/if}
      </figcaption>
    </figure>
    {#if sensor === 'starting'}
      <p class="note" aria-live="polite">{w('starting')}</p>
    {:else if sensor === 'ask'}
      <button type="button" class="btn ink start" onclick={ask}>{w('ask')}</button>
      <p class="note">{w('askHint')}</p>
    {:else if sensor === 'denied'}
      <p class="note bad" role="alert">{w('denied')}</p>
    {:else if sensor === 'none'}
      <p class="note" role="status">{w('none')}</p>
    {/if}
  </div>

  <div class="stack">
    <dl class="spec">
      <div>
        <dt>{w('surface')}</dt>
        <dd>
          <Seg
            label={w('surface')}
            value={o.surface}
            options={[
              { value: 'auto', label: w('auto') },
              { value: 'flat', label: w('flat') },
              { value: 'edge', label: w('edge') },
            ]}
            onchange={(v) => (o.surface = v)}
          />
        </dd>
      </div>
      <div>
        <dt>{w('reading')}</dt>
        <dd>
          {#if shown}
            <div class="big"><b data-reading={tenth(shown.value)}>{deg(shown.value)}°</b></div>
            {#if shown.surface === 'flat'}
              <span class="note axes" data-x={tenth(shown.x)} data-y={tenth(shown.y)}>{w('across', { a: deg(shown.x) })} · {w('along', { a: deg(shown.y) })}</span>
            {/if}
            <span class="note" data-slope>{w('slope', { p: formatNumber(slopePercent(shown.value), mark, { min: 1, max: 1 }) })}</span>
          {:else}
            <span class="note">–</span>
          {/if}
        </dd>
      </div>
    </dl>
    <div class="acts">
      <button type="button" class="btn" aria-pressed={!!held} disabled={!ready} onclick={hold}>
        {#if held}<Play aria-hidden="true" />{w('release')}{:else}<Pause aria-hidden="true" />{w('hold')}{/if}
      </button>
      <button type="button" class="btn" disabled={!ready} onclick={calibrate}><Crosshair aria-hidden="true" />{w('calibrate')}</button>
    </div>
    {#if held}<p class="note">{w('held')}</p>{/if}
    <p class="note">{calibrated ? w('calibrated') : w('notCalibrated')}</p>
    {#if calibrated}
      <button type="button" class="link forget" onclick={forget}><RotateCcw aria-hidden="true" />{w('reset')}</button>
    {:else}
      <p class="note">{w('calHint')}</p>
    {/if}
    {#if sensor !== 'none' && sensor !== 'denied'}
      <p class="note">{awake.note === 'denied' ? w('lockDenied') : canLock ? w('lockOn') : w('lockOff')}</p>
    {/if}
  </div>
</div>
<p class="sr" aria-live="polite">{said}</p>

<style>
  .face {
    display: grid;
    gap: 10px;
    justify-items: center;
    padding: 18px 14px 16px;
    border: 1px solid var(--ink);
    background: var(--card);
    min-width: 0;
  }

  .face svg {
    width: min(100%, 360px);
    height: auto;
    aspect-ratio: 1;
    overflow: visible;
  }

  .rim {
    fill: var(--sunk);
    stroke: var(--ink);
    stroke-width: 1.5;
  }

  .ring {
    fill: none;
    stroke: var(--rule);
    stroke-width: 1;
  }

  .cross {
    stroke: var(--rule);
    stroke-width: 1;
    stroke-dasharray: 4 4;
  }

  .target {
    fill: none;
    stroke: var(--ink);
    stroke-width: 1.5;
  }

  .bubble {
    fill: var(--card);
    stroke: var(--ink);
    stroke-width: 2;
  }

  /* Level: the bubble is marked. */
  .face.on .bubble {
    fill: var(--mark);
    stroke: var(--ink);
  }

  .face.off svg {
    opacity: 0.45;
  }

  .face figcaption {
    display: grid;
    justify-items: center;
    gap: 2px;
  }

  .deg {
    font-size: clamp(40px, 11vw, 64px);
    font-weight: 800;
    letter-spacing: -0.04em;
    line-height: 1;
    font-variant-numeric: tabular-nums;
  }

  .face .m {
    min-height: 1.4em;
    color: var(--ink-2);
    text-transform: uppercase;
    font-size: 11px;
  }

  .acts {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .acts .btn,
  .start {
    min-height: 44px;
  }

  .start {
    justify-self: start;
  }

  .forget {
    justify-self: start;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 40px;
  }

  .forget :global(svg) {
    width: 16px;
    height: 16px;
  }

  @media (max-width: 759px) {
    .face svg {
      width: min(100%, 300px);
    }
  }
</style>
