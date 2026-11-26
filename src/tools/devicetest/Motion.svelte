<!--
  The Motion sensors check: for three seconds, do orientation and motion readings arrive, and how
  many. iOS asks for them from the tap first; a computer has none and says so.
-->
<script lang="ts">
  import { words } from '../../lib/i18n.svelte.ts';
  import { formatNumber } from '../../lib/numbers.ts';
  import { shared } from '../../lib/settings.svelte.ts';

  interface Props {
    onresult: (detail: string) => void;
  }

  let { onresult }: Props = $props();

  const SECONDS = 3;

  const w = words({
    en: {
      how: 'Tap Listen and tilt the device a little: both kinds of reading should arrive.',
      listen: 'Listen for 3 seconds',
      again: 'Listen again',
      listening: 'Listening…',
      orientation: 'Orientation',
      motion: 'Motion',
      'readings.one': '{n} reading',
      'readings.other': '{n} readings',
      tilt: 'front to back {b}° · side to side {g}°',
      accel: '{a} m/s² with gravity',
      none: 'No readings arrived: this device has no motion sensors, or the browser doesn’t share them.',
      denied: 'The sensors weren’t allowed. Allow motion and orientation access for this site in the browser’s settings, then reload.',
      result: 'orientation {o}, motion {m}',
    },
    de: {
      how: 'Tipp auf Zuhören und neig das Gerät ein wenig: beide Arten von Messwerten sollten kommen.',
      listen: '3 Sekunden zuhören',
      again: 'Noch mal zuhören',
      listening: 'Hört zu…',
      orientation: 'Ausrichtung',
      motion: 'Bewegung',
      'readings.one': '{n} Messwert',
      'readings.other': '{n} Messwerte',
      tilt: 'vorn–hinten {b}° · seitlich {g}°',
      accel: '{a} m/s² mit Schwerkraft',
      none: 'Keine Messwerte: dieses Gerät hat keine Bewegungssensoren, oder der Browser gibt sie nicht weiter.',
      denied: 'Die Sensoren wurden nicht erlaubt. Erlaub Bewegung und Ausrichtung für diese Seite in den Browser-Einstellungen und lade neu.',
      result: 'Ausrichtung {o}, Bewegung {m}',
    },
  });

  let phase = $state<'idle' | 'listening' | 'done'>('idle');
  let denied = $state(false);
  let orient = $state(0);
  let moves = $state(0);
  let tilt = $state<{ b: number; g: number } | null>(null);
  let accel = $state<number | null>(null);
  let timer: ReturnType<typeof setTimeout> | undefined;

  const mark = $derived(shared.decimal);
  const num = (v: number) => formatNumber(v, mark, { min: 1, max: 1 });

  const onOrient = (e: DeviceOrientationEvent) => {
    if (typeof e.beta !== 'number' || typeof e.gamma !== 'number') return;
    orient++;
    tilt = { b: e.beta, g: e.gamma };
  };
  const onMotion = (e: DeviceMotionEvent) => {
    const a = e.accelerationIncludingGravity;
    if (!a || (typeof a.x !== 'number' && typeof a.y !== 'number' && typeof a.z !== 'number')) return;
    moves++;
    accel = Math.hypot(a.x ?? 0, a.y ?? 0, a.z ?? 0);
  };

  type Asking = { requestPermission?: () => Promise<'granted' | 'denied'> };

  async function listen() {
    stop();
    denied = false;
    orient = 0;
    moves = 0;
    tilt = null;
    accel = null;
    // iOS: both asked from this tap, before anything else is awaited.
    const asks = [typeof DeviceMotionEvent === 'undefined' ? null : (DeviceMotionEvent as unknown as Asking), typeof DeviceOrientationEvent === 'undefined' ? null : (DeviceOrientationEvent as unknown as Asking)]
      .map((C) => (typeof C?.requestPermission === 'function' ? C.requestPermission().catch(() => 'denied' as const) : null))
      .filter(Boolean);
    phase = 'listening';
    if (asks.length) {
      const answers = await Promise.all(asks);
      if (answers.some((a) => a !== 'granted')) denied = true;
    }
    addEventListener('deviceorientation', onOrient);
    addEventListener('devicemotion', onMotion);
    timer = setTimeout(done, SECONDS * 1000);
  }

  function stop() {
    clearTimeout(timer);
    removeEventListener('deviceorientation', onOrient);
    removeEventListener('devicemotion', onMotion);
  }

  function done() {
    stop();
    phase = 'done';
    onresult(w('result', { o: w('readings', { n: orient }), m: w('readings', { n: moves }) }));
  }

  $effect(() => () => stop());
</script>

<p class="note">{w('how')}</p>
<button type="button" class="btn ink go" disabled={phase === 'listening'} onclick={listen}>{phase === 'done' ? w('again') : w('listen')}</button>
{#if phase !== 'idle'}
  <dl class="spec read">
    <div>
      <dt>{w('orientation')}</dt>
      <dd>
        <b data-orientation={orient}>{w('readings', { n: orient })}</b>
        {#if tilt}<span class="note m">{w('tilt', { b: num(tilt.b), g: num(tilt.g) })}</span>{/if}
      </dd>
    </div>
    <div>
      <dt>{w('motion')}</dt>
      <dd>
        <b data-motion={moves}>{w('readings', { n: moves })}</b>
        {#if accel !== null}<span class="note m">{w('accel', { a: num(accel) })}</span>{/if}
      </dd>
    </div>
  </dl>
  {#if phase === 'listening'}<p class="note" aria-live="polite">{w('listening')}</p>{/if}
  {#if phase === 'done' && !orient && !moves}{#if denied}<p class="note bad" role="alert">{w('denied')}</p>{:else}<p class="note" role="status">{w('none')}</p>{/if}{/if}
{/if}

<style>
  .go {
    justify-self: start;
    min-height: 44px;
  }

  .read {
    border-top: 1px solid var(--rule);
  }
</style>
