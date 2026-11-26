<!--
  The Speakers check: three short tones on the left, on the right and on both (a StereoPannerNode
  puts them on one side), and a bass sweep from 30 to 250 Hz that makes a loose speaker rattle. Sound
  only starts from a tap (iOS); everything stops when the check closes.
-->
<script lang="ts">
  import { Square } from '@lucide/svelte';
  import { words } from '../../lib/i18n.svelte.ts';
  import { unlockAudio } from '../../lib/sound.ts';

  const w = words({
    en: {
      how: 'Turn the volume up to about half. Each side should sound clean and as loud as the other; the sweep should climb smoothly, with no buzz or rattle.',
      left: 'Left',
      right: 'Right',
      both: 'Both',
      sweep: 'Bass sweep',
      stop: 'Stop',
      playing: 'Playing: {what}',
      noAudio: 'This browser can’t play sound here.',
      noPan: 'This browser can’t put a sound on one side: left and right play on both.',
      silent: 'On an iPhone, the ring/silent switch doesn’t mute this; the volume buttons do.',
    },
    de: {
      how: 'Dreh die Lautstärke etwa auf die Hälfte. Jede Seite sollte sauber und gleich laut klingen; der Sweep sollte gleichmäßig steigen, ohne Brummen oder Klappern.',
      left: 'Links',
      right: 'Rechts',
      both: 'Beide',
      sweep: 'Bass-Sweep',
      stop: 'Stopp',
      playing: 'Spielt: {what}',
      noAudio: 'Dieser Browser kann hier keinen Ton abspielen.',
      noPan: 'Dieser Browser kann einen Ton nicht auf eine Seite legen: links und rechts klingen auf beiden.',
      silent: 'Beim iPhone stellt der Stummschalter das nicht stumm; die Lautstärketasten schon.',
    },
  });

  type What = 'left' | 'right' | 'both' | 'sweep';
  const KINDS: What[] = ['left', 'right', 'both', 'sweep'];
  let playing = $state<What | null>(null);
  let problem = $state('');
  let panless = $state(false);
  let nodes: AudioNode[] = [];
  let sources: OscillatorNode[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;

  function stop() {
    clearTimeout(timer);
    for (const s of sources) {
      try {
        s.stop();
      } catch {}
    }
    for (const n of [...sources, ...nodes]) n.disconnect();
    sources = [];
    nodes = [];
    playing = null;
  }

  function play(what: What) {
    stop();
    problem = '';
    const ctx = unlockAudio({ playback: true });
    if (!ctx) {
      problem = w('noAudio');
      return;
    }
    const t = ctx.currentTime + 0.05;
    const out = ctx.createGain();
    out.gain.value = what === 'sweep' ? 0.5 : 0.3;
    const pan = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
    panless = !pan && (what === 'left' || what === 'right');
    if (pan) {
      pan.pan.value = what === 'left' ? -1 : what === 'right' ? 1 : 0;
      out.connect(pan).connect(ctx.destination);
      nodes.push(pan);
    } else out.connect(ctx.destination);
    nodes.push(out);

    let end = t;
    if (what === 'sweep') {
      // 30 Hz to 250 Hz in 8 s, climbing evenly in pitch, faded in and out.
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(30, t);
      osc.frequency.exponentialRampToValueAtTime(250, t + 8);
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(1, t + 0.3);
      env.gain.setValueAtTime(1, t + 7.6);
      env.gain.linearRampToValueAtTime(0, t + 8);
      osc.connect(env).connect(out);
      osc.start(t);
      osc.stop(t + 8.05);
      sources.push(osc);
      nodes.push(env);
      end = t + 8.05;
    } else {
      // Three soft tones, a fifth apart, so each side is easy to tell.
      [523.25, 659.25, 783.99].forEach((hz, i) => {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        const at = t + i * 0.32;
        osc.type = 'triangle';
        osc.frequency.value = hz;
        env.gain.setValueAtTime(0, at);
        env.gain.linearRampToValueAtTime(1, at + 0.02);
        env.gain.exponentialRampToValueAtTime(0.001, at + 0.3);
        osc.connect(env).connect(out);
        osc.start(at);
        osc.stop(at + 0.32);
        sources.push(osc);
        nodes.push(env);
        end = at + 0.32;
      });
    }
    playing = what;
    timer = setTimeout(() => {
      if (playing === what) stop();
    }, (end - ctx.currentTime) * 1000 + 100);
  }

  $effect(() => () => stop());
</script>

<p class="note">{w('how')}</p>
<div class="acts">
  {#each KINDS as what (what)}
    <button type="button" class="btn" class:ink={playing === what} aria-pressed={playing === what} onclick={() => play(what)}>{w(what)}</button>
  {/each}
  <button type="button" class="btn" disabled={!playing} onclick={stop}><Square aria-hidden="true" />{w('stop')}</button>
</div>
<p class="note" aria-live="polite" data-playing={playing ?? ''}>{playing ? w('playing', { what: w(playing) }) : ''}</p>
{#if problem}<p class="note bad" role="alert">{problem}</p>{/if}
{#if panless}<p class="note">{w('noPan')}</p>{/if}
<p class="note">{w('silent')}</p>

<style>
  .acts {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .acts .btn {
    min-height: 44px;
  }
</style>
