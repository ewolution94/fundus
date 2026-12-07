<!--
  F-305 Tuner & metronome. The tuner listens to the microphone (no echo cancelling, noise suppression
  or gain control, so the note arrives as played), finds its pitch with YIN and shows the note, its
  octave and a cents needle (±5 is in tune), chromatic or against a guitar's, bass's, ukulele's or
  violin's strings, with A4 anywhere from 415 to 466 Hz and German names (H, B) on a switch. The
  microphone stops when the tool closes or the page hides; nothing is recorded. Beside it a
  metronome: Web Audio clicks placed 100 ms ahead by a 25 ms timer, 30–300 BPM, 1–12 beats a bar,
  the accent on one, up to four clicks a beat, tap tempo; Space starts and stops it, T taps. A tempo
  handed over (Tap tempo's, F-307, or a number another tool gives) sets the metronome.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { Mic, MicOff, Play, Square, Minus, Plus, Hand } from '@lucide/svelte';
  import Seg from '../../components/kit/Seg.svelte';
  import Check from '../../components/kit/Check.svelte';
  import NumIn from '../../components/kit/NumIn.svelte';
  import { words, locale } from '../../lib/i18n.svelte.ts';
  import { shared } from '../../lib/settings.svelte.ts';
  import { remember } from '../../lib/memory.svelte.ts';
  import { unlockAudio } from '../../lib/sound.ts';
  import { space } from '../../lib/space.ts';
  import { Awake } from '../../lib/awake.svelte.ts';
  import { parseNumber, formatNumber } from '../../lib/numbers.ts';
  import { texts, type Item } from '../../lib/inbox.svelte.ts';
  import { clear } from '../../lib/leave.svelte.ts';
  import type { Tool } from '../../lib/catalog.ts';
  import { A4_DEFAULT, A4_MAX, A4_MIN, GATES, IN_TUNE, PRESETS, Steady, clampA4, label, needle, read, rmsDb, shortest, sounding, yin, type Gate, type Names, type Preset, type Reading } from './tuner.ts';
  import { AHEAD, AHEAD_HIDDEN, MAX_BEATS, MAX_BPM, MAX_SUBDIVISIONS, MIN_BPM, Schedule, TIMER_MS, clampBeats, clampBpm, clampSub, tap, tapBpm, tempoName, type Click } from './metronome.ts';

  let { tool: _tool, items }: { tool: Tool; items: Item[] } = $props();

  const w = words({
    en: {
      tuner: 'Tuner',
      metronome: 'Metronome',
      listen: 'Listen',
      stopListening: 'Stop listening',
      starting: 'Asking for the microphone…',
      play: 'Play a note.',
      listening: 'Listening. Nothing is recorded.',
      quiet: 'Too quiet: play louder or closer, or lower the gate.',
      idle: 'The microphone stays off until you tap Listen, and stops when you leave.',
      denied: 'The microphone wasn’t allowed. Allow it for this site in the browser’s settings, then tap Listen again.',
      noMic: 'No microphone here, or the browser can’t use it.',
      noAudio: 'This browser can’t work with sound.',
      stoppedHidden: 'The microphone stopped while the page was hidden.',
      instrument: 'Instrument',
      chromatic: 'Chromatic',
      guitar: 'Guitar',
      bass: 'Bass',
      ukulele: 'Ukulele',
      violin: 'Violin',
      a4: 'A4',
      lower: 'Lower A4',
      higher: 'Raise A4',
      a4Field: 'A4 in hertz',
      a4Range: 'From 415 to 466 Hz.',
      names: 'Names',
      gate: 'Gate',
      gateLow: 'Quiet room',
      gateMid: 'Normal',
      gateHigh: 'Noisy',
      gateNote: 'Sounds under the gate are ignored.',
      cents: '{n} cents',
      inTune: 'In tune',
      flat: '{n} cents flat',
      sharp: '{n} cents sharp',
      scale: 'Cents off, from −50 to +50',
      strings: 'Strings',
      said: '{note}, {how}',
      tempo: 'Tempo',
      bpm: 'Beats per minute',
      slower: 'Slower',
      faster: 'Faster',
      bpmRange: 'From 30 to 300 BPM.',
      start: 'Start',
      stop: 'Stop',
      tap: 'Tap',
      taps: '{n} taps',
      tapHint: 'Tap along: the last four taps set the tempo.',
      beats: 'Beats',
      fewer: 'Fewer beats a bar',
      more: 'More beats a bar',
      perBar: '{n} a bar',
      accentRow: 'Accent',
      accent: 'Accent on one',
      clicks: 'Clicks a beat',
      keys: 'Space starts and stops, T taps.',
      beat: 'Beat {n}',
      lockOn: 'The screen stays on while the tuner listens or the metronome plays.',
      lockOff: 'This browser can’t keep the screen on: keep it awake yourself.',
      lockDenied: 'The browser didn’t let the screen stay on: keep it awake yourself.',
    },
    de: {
      tuner: 'Stimmgerät',
      metronome: 'Metronom',
      listen: 'Zuhören',
      stopListening: 'Nicht mehr zuhören',
      starting: 'Das Mikrofon wird angefragt…',
      play: 'Spiel einen Ton.',
      listening: 'Hört zu. Nichts wird aufgenommen.',
      quiet: 'Zu leise: spiel lauter oder näher, oder senk die Schwelle.',
      idle: 'Das Mikrofon bleibt aus, bis du auf Zuhören tippst, und geht aus, wenn du gehst.',
      denied: 'Das Mikrofon wurde nicht erlaubt. Erlaub es für diese Seite in den Browser-Einstellungen und tipp noch mal auf Zuhören.',
      noMic: 'Hier gibt es kein Mikrofon, oder der Browser kann es nicht nutzen.',
      noAudio: 'Dieser Browser kann nicht mit Ton arbeiten.',
      stoppedHidden: 'Das Mikrofon ist ausgegangen, als die Seite verdeckt war.',
      instrument: 'Instrument',
      chromatic: 'Chromatisch',
      guitar: 'Gitarre',
      bass: 'Bass',
      ukulele: 'Ukulele',
      violin: 'Geige',
      a4: 'A4',
      lower: 'A4 tiefer',
      higher: 'A4 höher',
      a4Field: 'A4 in Hertz',
      a4Range: 'Von 415 bis 466 Hz.',
      names: 'Namen',
      gate: 'Schwelle',
      gateLow: 'Stiller Raum',
      gateMid: 'Normal',
      gateHigh: 'Laut',
      gateNote: 'Was leiser ist als die Schwelle, wird überhört.',
      cents: '{n} Cent',
      inTune: 'Gestimmt',
      flat: '{n} Cent zu tief',
      sharp: '{n} Cent zu hoch',
      scale: 'Abweichung in Cent, von −50 bis +50',
      strings: 'Saiten',
      said: '{note}, {how}',
      tempo: 'Tempo',
      bpm: 'Schläge pro Minute',
      slower: 'Langsamer',
      faster: 'Schneller',
      bpmRange: 'Von 30 bis 300 BPM.',
      start: 'Start',
      stop: 'Stopp',
      tap: 'Tippen',
      taps: '{n}-mal getippt',
      tapHint: 'Tipp mit: die letzten vier Tipper setzen das Tempo.',
      beats: 'Schläge',
      fewer: 'Weniger Schläge pro Takt',
      more: 'Mehr Schläge pro Takt',
      perBar: '{n} pro Takt',
      accentRow: 'Betonung',
      accent: 'Betonung auf der Eins',
      clicks: 'Klicks pro Schlag',
      keys: 'Leertaste startet und stoppt, T tippt.',
      beat: 'Schlag {n}',
      lockOn: 'Der Bildschirm bleibt an, solange das Stimmgerät zuhört oder das Metronom läuft.',
      lockOff: 'Dieser Browser kann den Bildschirm nicht anlassen: halt ihn selbst wach.',
      lockDenied: 'Der Browser hat den Bildschirm nicht anlassen wollen: halt ihn selbst wach.',
    },
  });

  // Everything here is a choice and kept: the instrument, A4, the names, the gate, the tempo and bar.
  const o = remember('tuner', {
    preset: 'chromatic' as Preset,
    a4: A4_DEFAULT,
    names: '' as '' | Names,
    gate: 'mid' as Gate,
    bpm: 120,
    beats: 4,
    sub: 1,
    accent: true,
  });

  const names = $derived<Names>(o.names || (locale() === 'de' ? 'de' : 'en'));
  const a4 = $derived(clampA4(o.a4));
  const strings = $derived(PRESETS[o.preset] ?? []);
  const mark = $derived(shared.decimal);
  const PRESET_IDS: Preset[] = ['chromatic', 'guitar', 'bass', 'ukulele', 'violin'];

  // ── The tuner ───────────────────────────────────────────────────────────────────────────

  interface Listening {
    stream: MediaStream;
    ctx: AudioContext;
    source: MediaStreamAudioSourceNode;
    analyser: AnalyserNode;
    sink: GainNode;
    buffer: Float32Array<ArrayBuffer>;
  }

  let mic: Listening | null = null;
  let phase = $state<'off' | 'starting' | 'on'>('off');
  let problem = $state('');
  let reading = $state<Reading | null>(null);
  /** The last reading is older than the hold: it shows, dimmed. */
  let stale = $state(false);
  let loud = $state(true);
  let said = $state('');
  let hiddenNote = $state(false);
  let frame = 0;
  let lastRun = 0;
  let lastHeard = 0;
  let saidKey = '';
  /** Bumped by every stop: a start still asking for the microphone gives up when it's moved on. */
  let generation = 0;
  const steady = new Steady(5);
  const HOLD_MS = 1500;

  /** The range YIN searches: a little around the instrument's strings, all of it for chromatic. */
  const range = $derived.by(() => {
    if (!strings.length) return { minHz: 30, maxHz: 2100 };
    const lo = Math.min(...strings);
    const hi = Math.max(...strings);
    return { minHz: Math.max(25, a4 * 2 ** ((lo - 69 - 5) / 12)), maxHz: a4 * 2 ** ((hi - 69 + 14) / 12) };
  });

  async function listen() {
    if (phase !== 'off') return stopListening();
    problem = '';
    hiddenNote = false;
    // From the tap: the context starts here (iOS starts sound only from one).
    const ctx = unlockAudio();
    if (!ctx) {
      problem = w('noAudio');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      problem = w('noMic');
      return;
    }
    const mine = ++generation;
    phase = 'starting';
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    } catch (error) {
      if (mine !== generation) return;
      phase = 'off';
      problem = (error as DOMException)?.name === 'NotAllowedError' ? w('denied') : w('noMic');
      return;
    }
    if (mine !== generation) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    if (ctx.state !== 'running') await ctx.resume().catch(() => undefined);
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 4096;
    // Silent, but pulled: some engines only run what reaches the speakers.
    const sink = ctx.createGain();
    sink.gain.value = 0;
    source.connect(analyser);
    analyser.connect(sink).connect(ctx.destination);
    mic = { stream, ctx, source, analyser, sink, buffer: new Float32Array(analyser.fftSize) };
    steady.clear();
    reading = null;
    phase = 'on';
    frame = requestAnimationFrame(analyse);
  }

  function analyse(now: number) {
    if (!mic) return;
    frame = requestAnimationFrame(analyse);
    // About twenty readings a second: YIN on 4096 samples is a few milliseconds' work.
    if (now - lastRun < 45) return;
    lastRun = now;
    mic.analyser.getFloatTimeDomainData(mic.buffer);
    // Only the part with sound in it: a short note in a window of silence still reads.
    const part = sounding(mic.buffer);
    const level = rmsDb(part);
    const gated = level < GATES[o.gate];
    const pitch = gated || part.length < shortest(mic.ctx.sampleRate) ? null : yin(part, mic.ctx.sampleRate, range);
    if (pitch && pitch.clarity > 0.6) {
      const hz = steady.push(pitch.hz);
      if (Number.isFinite(hz)) {
        reading = read(hz, a4, strings, names);
        lastHeard = now;
        stale = false;
        loud = true;
        speak(reading);
      }
    } else {
      if (now - lastHeard > HOLD_MS) {
        stale = true;
        steady.clear();
      }
      loud = !gated || (reading !== null && !stale);
    }
  }

  /** What a screen reader hears: only when the note or its side of in tune changes. */
  function speak(r: Reading) {
    const how = Math.abs(r.cents) <= IN_TUNE ? 'in' : r.cents < 0 ? 'flat' : 'sharp';
    const key = `${r.midi}|${how}`;
    if (key === saidKey) return;
    saidKey = key;
    said = w('said', { note: `${r.name}${r.octave}`, how: howText(r.cents) });
  }

  function howText(c: number) {
    const n = Math.round(Math.abs(c));
    return Math.abs(c) <= IN_TUNE ? w('inTune') : c < 0 ? w('flat', { n }) : w('sharp', { n });
  }

  function stopListening() {
    generation++;
    cancelAnimationFrame(frame);
    if (mic) {
      mic.stream.getTracks().forEach((t) => t.stop());
      mic.source.disconnect();
      mic.analyser.disconnect();
      mic.sink.disconnect();
    }
    mic = null;
    phase = 'off';
    stale = true;
    saidKey = '';
  }

  // A reading follows A4, the names and the strings at once.
  $effect(() => {
    const hz = untrack(() => reading?.hz);
    const a = a4;
    const s = strings;
    const n = names;
    if (hz) reading = read(hz, a, s, n);
  });

  const inTune = $derived(reading !== null && !stale && Math.abs(reading.cents) <= IN_TUNE);
  const status = $derived(
    problem ? '' : phase === 'starting' ? w('starting') : phase === 'on' ? (!loud ? w('quiet') : reading && !stale ? w('listening') : w('play')) : w('idle'),
  );

  let a4Text = $state(formatNumber(clampA4(o.a4), shared.decimal, { max: 1, group: false }));
  const a4Ok = $derived.by(() => {
    const v = parseNumber(a4Text);
    return Number.isFinite(v) && v >= A4_MIN && v <= A4_MAX;
  });

  function setA4(v: number) {
    o.a4 = clampA4(v);
    a4Text = formatNumber(o.a4, mark, { max: 1, group: false });
  }

  function typeA4(text: string) {
    a4Text = text;
    const v = parseNumber(text);
    if (Number.isFinite(v) && v >= A4_MIN && v <= A4_MAX) o.a4 = clampA4(v);
  }

  // The scale: 3 units a cent, −50 at 10, +50 at 310.
  const X = (c: number) => 160 + needle(c) * 3;

  // ── The metronome ───────────────────────────────────────────────────────────────────────

  let running = $state(false);
  let lit = $state<{ beat: number; sub: number } | null>(null);
  let taps = $state<number[]>([]);
  let bpmText = $state(String(clampBpm(o.bpm)));
  let clickCtx: AudioContext | null = null;
  let schedule: Schedule | null = null;
  let timer: ReturnType<typeof setInterval> | undefined;
  let queue: Click[] = [];
  let beatFrame = 0;
  let out: GainNode | null = null;

  const bpm = $derived(clampBpm(o.bpm));
  const beats = $derived(clampBeats(o.beats));
  const sub = $derived(clampSub(o.sub));
  const meter = () => ({ bpm, beats, subdivisions: sub, accent: o.accent });
  const bpmOk = $derived.by(() => {
    const v = parseNumber(bpmText);
    return Number.isFinite(v) && v >= MIN_BPM && v <= MAX_BPM;
  });

  function setBpm(v: number) {
    o.bpm = clampBpm(v);
    bpmText = String(o.bpm);
  }

  function typeBpm(text: string) {
    bpmText = text;
    const v = parseNumber(text);
    if (Number.isFinite(v) && v >= MIN_BPM && v <= MAX_BPM) o.bpm = clampBpm(v);
  }

  function toggle() {
    if (running) stopClicks();
    else startClicks();
  }

  function startClicks() {
    const ctx = unlockAudio({ playback: true });
    if (!ctx) {
      problem = w('noAudio');
      return;
    }
    clickCtx = ctx;
    out = ctx.createGain();
    out.gain.value = 1;
    out.connect(ctx.destination);
    schedule = new Schedule(ctx.currentTime + 0.08);
    queue = [];
    running = true;
    tick();
    timer = setInterval(tick, TIMER_MS);
    beatFrame = requestAnimationFrame(showBeat);
  }

  function tick() {
    if (!clickCtx || !schedule) return;
    const now = clickCtx.currentTime;
    const m = meter();
    schedule.catchUp(now, m);
    for (const c of schedule.due(now + (document.visibilityState === 'hidden' ? AHEAD_HIDDEN : AHEAD), m)) {
      click(c);
      queue.push(c);
    }
  }

  /** A short tick on the audio clock: higher and louder on one, quieter between beats. */
  function click(c: Click) {
    if (!clickCtx || !out) return;
    const osc = clickCtx.createOscillator();
    const g = clickCtx.createGain();
    osc.type = 'sine';
    osc.frequency.value = c.accent ? 1760 : c.sub === 0 ? 1320 : 990;
    const level = c.accent ? 0.6 : c.sub === 0 ? 0.42 : 0.22;
    const t = Math.max(c.time, clickCtx.currentTime);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(level, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
    osc.connect(g).connect(out);
    osc.start(t);
    osc.stop(t + 0.05);
    osc.onended = () => g.disconnect();
  }

  /** The beat lights when it's heard: the click's time plus the output's own delay. */
  function showBeat() {
    if (!running || !clickCtx) return;
    beatFrame = requestAnimationFrame(showBeat);
    const lag = Math.min(0.3, Math.max(0, clickCtx.outputLatency || 0));
    const now = clickCtx.currentTime - lag;
    let current: Click | null = null;
    while (queue.length && queue[0].time <= now) current = queue.shift()!;
    if (current) lit = { beat: current.beat, sub: current.sub };
  }

  function stopClicks() {
    clearInterval(timer);
    cancelAnimationFrame(beatFrame);
    if (out && clickCtx) {
      // A quick fade, so a click cut off doesn't pop.
      const now = clickCtx.currentTime;
      out.gain.setValueAtTime(out.gain.value, now);
      out.gain.linearRampToValueAtTime(0, now + 0.02);
      const old = out;
      setTimeout(() => old.disconnect(), 60);
    }
    out = null;
    schedule = null;
    queue = [];
    running = false;
    lit = null;
  }

  function tapIn(e: Event) {
    // The tap is a gesture: the context may start here (iOS).
    unlockAudio({ playback: true });
    // The moment of the tap itself, not of this handler: a busy page would stretch the gaps.
    taps = tap(taps, e.timeStamp / 1000);
    const v = tapBpm(taps);
    if (v) setBpm(v);
  }

  // Space starts and stops the metronome (lib/space.ts); T taps, not while typing in a field.
  $effect(() => space(toggle));
  $effect(() => {
    const inField = (e: KeyboardEvent) => e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable]');
    const down = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || inField(e) || e.defaultPrevented || e.repeat) return;
      if (e.key !== 't' && e.key !== 'T') return;
      e.preventDefault();
      tapIn(e);
    };
    addEventListener('keydown', down);
    return () => removeEventListener('keydown', down);
  });

  // The screen stays on while the tuner listens or the metronome plays.
  const awake = new Awake();
  $effect(() => {
    void awake.set(phase === 'on' || running);
  });
  $effect(() => () => awake.destroy());

  // The microphone stops when the page is hidden; both stop when the tool closes.
  $effect(() => {
    const hidden = () => {
      if (document.visibilityState !== 'hidden' || phase === 'off') return;
      stopListening();
      problem = '';
      said = w('stoppedHidden');
      hiddenNote = true;
    };
    document.addEventListener('visibilitychange', hidden);
    return () => {
      document.removeEventListener('visibilitychange', hidden);
      stopListening();
      stopClicks();
    };
  });

  const centsText = $derived(reading ? `${reading.cents > 0.5 ? '+' : reading.cents < -0.5 ? '−' : '±'}${Math.round(Math.abs(reading.cents))}` : '');
  const hzText = $derived(reading ? `${formatNumber(reading.hz, mark, { min: 1, max: 1, group: false })} Hz` : '– Hz');

  // A tempo handed over (Tap tempo's, or a number another tool gives) sets the metronome, which then
  // comes into view; a number outside 30–300 is let be. Only a setting: nothing leaving would lose.
  const givenBpm = untrack(() => texts(items).map((s) => parseNumber(s.trim())).find((v) => Number.isFinite(v) && v >= MIN_BPM && v <= MAX_BPM));
  if (untrack(() => items.length)) clear();
  if (givenBpm !== undefined) setBpm(givenBpm);
  let metronomeHead = $state<HTMLElement>();
  $effect(() => {
    if (givenBpm === undefined || !metronomeHead) return;
    const box = metronomeHead.getBoundingClientRect();
    if (box.top < 0 || box.bottom > innerHeight * 0.6) metronomeHead.scrollIntoView({ block: 'start' });
  });
</script>

{#snippet lockNote()}
  {#if awake.note === 'on'}<p class="note">{w('lockOn')}</p>{:else if awake.note === 'off'}<p class="note">{w('lockOff')}</p>{:else if awake.note === 'denied'}<p class="note">{w('lockDenied')}</p>{/if}
{/snippet}

<div class="cols even tuner">
  <section class="stack" aria-labelledby="tu-tuner">
    <h2 class="h" id="tu-tuner">{w('tuner')}<em>A4 = {formatNumber(a4, mark, { max: 1, group: false })} Hz</em></h2>

    <div class="dial" class:on={phase === 'on' && reading !== null && !stale} class:tuned={inTune} data-note={reading ? `${reading.name}${reading.octave}` : ''} data-cents={reading ? reading.cents.toFixed(1) : ''} data-hz={reading ? reading.hz.toFixed(2) : ''}>
      <div class="pitch">
        <span class="name">{reading ? reading.name : '–'}</span><span class="oct">{reading ? reading.octave : ''}</span>
        <span class="dev">
          <b class:hl={inTune}>{reading ? (inTune ? w('inTune') : w('cents', { n: centsText })) : ' '}</b>
          <span>{hzText}</span>
        </span>
      </div>
      <svg class="scale" viewBox="0 0 320 58" role="img" aria-label={w('scale')}>
        <rect class="zone" x={X(-IN_TUNE)} y="6" width={X(IN_TUNE) - X(-IN_TUNE)} height="30" />
        {#each Array.from({ length: 21 }, (_, i) => -50 + i * 5) as c (c)}
          <line class="tick" class:major={c % 10 === 0} x1={X(c)} x2={X(c)} y1={c === 0 ? 4 : c % 10 === 0 ? 10 : 15} y2={c === 0 ? 38 : c % 10 === 0 ? 32 : 27} />
        {/each}
        {#each [-50, -25, 0, 25, 50] as c (c)}
          <text class="num" x={X(c)} y="52" text-anchor="middle">{c > 0 ? `+${c}` : c < 0 ? `−${-c}` : '0'}</text>
        {/each}
        <g class="needle" style:transform={`translateX(${reading ? needle(reading.cents) * 3 : 0}px)`} class:hidden={!reading}>
          <line x1="160" x2="160" y1="0" y2="42" />
          <path d="M155 0h10l-5 6z" />
        </g>
      </svg>
      {#if strings.length}
        <div class="strings" role="list" aria-label={w('strings')}>
          {#each strings as s, i (i)}
            <span role="listitem" class="string" class:at={reading?.string === i && !stale} class:tuned={reading?.string === i && inTune}>{label(s, names)}</span>
          {/each}
        </div>
      {/if}
    </div>

    <button type="button" class="btn main" class:ink={phase === 'off'} aria-pressed={phase !== 'off'} disabled={phase === 'starting'} onclick={listen}>
      {#if phase === 'off'}<Mic aria-hidden="true" />{w('listen')}{:else}<MicOff aria-hidden="true" />{w('stopListening')}{/if}
    </button>
    {#if problem}<p class="note bad" role="alert">{problem}</p>{:else}<p class="note" aria-live="polite">{status}</p>{/if}
    {#if hiddenNote && phase === 'off'}<p class="note">{w('stoppedHidden')}</p>{/if}
    {#if phase === 'on'}{@render lockNote()}{/if}

    <dl class="spec">
      <div>
        <dt>{w('instrument')}</dt>
        <dd>
          <Seg label={w('instrument')} value={o.preset} options={PRESET_IDS.map((p) => ({ value: p, label: w(p) }))} onchange={(v) => (o.preset = v)} />
        </dd>
      </div>
      <div>
        <dt>{w('a4')}</dt>
        <dd>
          <div class="stepper">
            <button type="button" class="btn step" aria-label={w('lower')} disabled={a4 <= A4_MIN} onclick={() => setA4(Math.ceil(a4) - 1)}><Minus aria-hidden="true" /></button>
            <NumIn label={w('a4Field')} value={a4Text} unit="Hz" size="mid" width="120px" oninput={typeA4} />
            <button type="button" class="btn step" aria-label={w('higher')} disabled={a4 >= A4_MAX} onclick={() => setA4(Math.floor(a4) + 1)}><Plus aria-hidden="true" /></button>
          </div>
          {#if !a4Ok}<span class="note bad" role="alert">{w('a4Range')}</span>{/if}
        </dd>
      </div>
      <div>
        <dt>{w('names')}</dt>
        <dd>
          <Seg
            label={w('names')}
            value={names}
            options={[
              { value: 'en', label: 'C D E … B' },
              { value: 'de', label: 'C D E … H' },
            ]}
            onchange={(v) => (o.names = v)}
          />
        </dd>
      </div>
      <div>
        <dt>{w('gate')}</dt>
        <dd>
          <Seg
            label={w('gate')}
            value={o.gate}
            options={[
              { value: 'low', label: w('gateLow') },
              { value: 'mid', label: w('gateMid') },
              { value: 'high', label: w('gateHigh') },
            ]}
            onchange={(v) => (o.gate = v)}
          />
          <span class="note">{w('gateNote')}</span>
        </dd>
      </div>
    </dl>
  </section>

  <section class="stack" aria-labelledby="tu-metronome">
    <h2 class="h" id="tu-metronome" bind:this={metronomeHead}>{w('metronome')}<em>{tempoName(bpm)}</em></h2>

    <div class="tempo">
      <button type="button" class="btn step" aria-label={w('slower')} disabled={bpm <= MIN_BPM} onclick={() => setBpm(bpm - 1)}><Minus aria-hidden="true" /></button>
      <NumIn label={w('bpm')} value={bpmText} unit="BPM" width="210px" inputmode="numeric" oninput={typeBpm} />
      <button type="button" class="btn step" aria-label={w('faster')} disabled={bpm >= MAX_BPM} onclick={() => setBpm(bpm + 1)}><Plus aria-hidden="true" /></button>
    </div>
    <input class="range" type="range" aria-label={w('tempo')} min={MIN_BPM} max={MAX_BPM} step="1" value={bpm} oninput={(e) => setBpm(Number(e.currentTarget.value))} />
    {#if !bpmOk}<p class="note bad" role="alert">{w('bpmRange')}</p>{/if}

    <div class="beats" aria-hidden="true" style:--n={beats} data-lit={lit ? `${lit.beat}.${lit.sub}` : ''}>
      {#each Array.from({ length: beats }, (_, i) => i) as b (b)}
        <span class="beat" class:one={b === 0 && o.accent && beats > 1} class:now={lit?.beat === b} class:half={lit?.beat === b && lit.sub > 0}></span>
      {/each}
    </div>

    <div class="acts">
      <button type="button" class="btn main" class:ink={!running} aria-pressed={running} aria-keyshortcuts="Space" onclick={toggle}>
        {#if running}<Square aria-hidden="true" />{w('stop')}{:else}<Play aria-hidden="true" />{w('start')}{/if}
      </button>
      <button type="button" class="btn main tap" onclick={tapIn}><Hand aria-hidden="true" />{w('tap')}</button>
    </div>
    <p class="note">{taps.length > 1 ? w('taps', { n: taps.length }) : w('tapHint')} {w('keys')}</p>
    {#if running && phase !== 'on'}{@render lockNote()}{/if}

    <dl class="spec">
      <div>
        <dt>{w('beats')}</dt>
        <dd>
          <div class="stepper">
            <button type="button" class="btn step" aria-label={w('fewer')} disabled={beats <= 1} onclick={() => (o.beats = clampBeats(beats - 1))}><Minus aria-hidden="true" /></button>
            <b class="count" data-beats={beats}>{w('perBar', { n: beats })}</b>
            <button type="button" class="btn step" aria-label={w('more')} disabled={beats >= MAX_BEATS} onclick={() => (o.beats = clampBeats(beats + 1))}><Plus aria-hidden="true" /></button>
          </div>
        </dd>
      </div>
      <div>
        <dt>{w('accentRow')}</dt>
        <dd><Check checked={o.accent} label={w('accent')} onchange={(v) => (o.accent = v)} /></dd>
      </div>
      <div>
        <dt>{w('clicks')}</dt>
        <dd>
          <Seg label={w('clicks')} value={sub} options={Array.from({ length: MAX_SUBDIVISIONS }, (_, i) => ({ value: i + 1, label: String(i + 1) }))} onchange={(v) => (o.sub = v)} />
        </dd>
      </div>
    </dl>
  </section>
</div>
<p class="sr" aria-live="polite">{said}</p>

<style>
  .tuner {
    align-items: start;
  }

  .dial {
    display: grid;
    gap: 6px;
    padding: 14px 14px 10px;
    border: 1.5px solid var(--ink);
    background: var(--card);
    color: var(--ink-2);
    min-width: 0;
  }

  .dial.on {
    color: var(--ink);
  }

  .pitch {
    display: flex;
    align-items: baseline;
    gap: 2px;
    min-width: 0;
  }

  .name {
    font-size: clamp(64px, 20vw, 104px);
    font-weight: 800;
    letter-spacing: -0.05em;
    line-height: 0.95;
  }

  .oct {
    font-size: 30px;
    font-weight: 700;
    min-width: 1ch;
  }

  .dev {
    display: grid;
    justify-items: end;
    gap: 4px;
    margin-left: auto;
    text-align: right;
    font-family: var(--mono);
    font-size: 13px;
    font-variant-numeric: tabular-nums;
  }

  .dev b {
    font-size: 18px;
    font-weight: 600;
    padding: 0 4px;
    white-space: nowrap;
  }

  .scale {
    width: 100%;
    height: auto;
    overflow: visible;
  }

  .zone {
    fill: var(--sunk);
  }

  .tuned .zone {
    fill: var(--mark);
  }

  .tick {
    stroke: var(--ink-2);
    stroke-width: 1;
  }

  .tick.major {
    stroke: var(--ink);
    stroke-width: 1.5;
  }

  .num {
    fill: var(--ink-2);
    font-family: var(--mono);
    font-size: 9px;
  }

  .needle {
    transition: transform 0.09s linear;
  }

  .needle line {
    stroke: var(--ink);
    stroke-width: 2.5;
  }

  .needle path {
    fill: var(--ink);
  }

  .needle.hidden {
    opacity: 0;
  }

  @media (prefers-reduced-motion: reduce) {
    .needle {
      transition: none;
    }
  }

  .strings {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    padding-top: 4px;
  }

  .string {
    min-width: 44px;
    padding: 5px 8px;
    border: 1.5px solid var(--rule);
    font-family: var(--mono);
    font-size: 13px;
    font-weight: 600;
    text-align: center;
    color: var(--ink-2);
  }

  .string.at {
    border-color: var(--ink);
    color: var(--ink);
  }

  .string.tuned {
    background: var(--mark);
    color: var(--mark-ink);
  }

  .stepper,
  .tempo {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }

  .tempo {
    gap: 12px;
  }

  .step {
    flex: none;
    width: 44px;
    height: 44px;
    padding: 0;
  }

  .count {
    min-width: 7ch;
    text-align: center;
    font-size: 16px;
    font-weight: 700;
  }

  /* One row however many beats: the squares shrink to fit a phone. */
  .beats {
    display: grid;
    grid-template-columns: repeat(var(--n), minmax(0, 40px));
    gap: 6px;
  }

  .beat {
    aspect-ratio: 1;
    border: 1.5px solid var(--ink-2);
    background: var(--card);
  }

  .beat.one {
    border-color: var(--ink);
    border-width: 3px;
  }

  .beat.now {
    background: var(--mark);
    border-color: var(--ink);
  }

  .beat.now.half {
    background: var(--sunk);
  }

  .acts {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
    gap: 8px;
  }
</style>
