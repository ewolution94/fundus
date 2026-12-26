<!--
  F-204 Slow motion: one question, how slow (the user, 2026-12-26; it was "Change the frame rate",
  with "What stays" and a row of rates, and they had to work out that keeping every frame at a lower
  rate is slow motion). A video opens at the slowest speed that still looks smooth for the frames it
  has, playing; 2, 4 and 8 times slower each say whether they're smooth. All of it, or one moment
  between two edges; the sound slowed with it, or off. No frame is ever invented, and no rate asked
  for: fewer frames at the same length is an option of F-202 Shrink a video.
  The id stays `fps`, so pins and recents from before still open it. Cancel holds until the speed,
  the moment, the sound or the video changes.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { Film } from '@lucide/svelte';
  import DropWell from '../../components/kit/DropWell.svelte';
  import FileRow from '../../components/kit/FileRow.svelte';
  import Seg from '../../components/kit/Seg.svelte';
  import SaveButton from '../../components/kit/SaveButton.svelte';
  import NextTools from '../../components/kit/NextTools.svelte';
  import { words } from '../../lib/i18n.svelte.ts';
  import { shared } from '../../lib/settings.svelte.ts';
  import { remember } from '../../lib/memory.svelte.ts';
  import { files as filesOf, type Item } from '../../lib/inbox.svelte.ts';
  import { perFile } from '../../lib/jobs.svelte.ts';
  import { formatBytes, isVideo, outName } from '../../lib/files.ts';
  import { formatNumber } from '../../lib/numbers.ts';
  import { clear } from '../../lib/leave.svelte.ts';
  import type { Output } from '../../lib/save.ts';
  import { VIDEO_FILES, type Tool } from '../../lib/catalog.ts';
  import { MIME, codecName, formatLength, spanKey, type Span } from '../trim/trim.ts';
  import { Problem, Stale, closeVideo, opener, thumbnails, type Opened } from '../trim/media.ts';
  import Player from './Player.svelte';
  import { SPEEDS, firstMoment, openingSpeed, plan as planFor, slowSuffix, slowestSmooth, smooth, type Speed } from './slow.ts';
  import { slowDown, targetFor, type Slow, type Target } from './encode.ts';

  let { tool, items }: { tool: Tool; items: Item[] } = $props();

  const w = words({
    en: {
      drop: 'Drop a video here, or choose one',
      dropHint: 'MP4, MOV (as phones record them) or WebM.',
      another: 'Another video',
      how: 'How slow',
      slower: 'slower',
      smooth: 'smooth',
      stutters: 'stutters',
      opens: 'Your video opens at the slowest speed that still looks smooth.',
      slowest: 'With {fps} fps, {k}× is the slowest that still looks smooth.',
      alsoSmooth: 'With {fps} fps this is smooth. {k}× would be too.',
      tooSlow: 'With {fps} fps this stutters a little. {k}× is smooth.',
      tooFew: 'This video has {fps} fps, too few pictures for smooth slow motion. Your phone’s Slo-mo films more.',
      part: 'Slow down',
      all: 'The whole video',
      one: 'Just one moment',
      oneHint: 'Drag the edges under the picture around the moment. The rest runs at normal speed.',
      sound: 'Sound',
      slowed: 'Slowed down too',
      off: 'Off',
      deeper: 'It gets deeper as it gets slower.',
      noSound: 'This video has no sound.',
      length: 'Length',
      result: 'Result',
      about: 'about {size}',
      reading: 'Reading {name}…',
      working: 'Slowing down… {pct} %',
      cancel: 'Cancel',
      stopped: 'Stopped.',
      restart: 'Slow it down',
      notVideo: '{name} isn’t a video.',
      unreadable: 'This browser can’t open {name}.',
      noVideo: '{name} has no picture: Convert audio takes its sound.',
      cantDecode: 'This browser can’t decode {codec} video, so it can’t slow down {name}.',
      cantEncode: 'This browser can’t encode video, so it can’t save slow motion.',
      fallback: 'This browser can’t write {want}: it saves an MP4 with {codec}.',
      noAudioEncoder: 'This browser can’t encode sound: the video is saved without it.',
      failed: 'Couldn’t slow down {name}.',
      tooBig: 'This video is too much for this browser’s memory, and this window can’t write to the device (a private window can’t).',
      noSpace: 'This device’s storage is full: there’s no room for the result. Make room, and try again.',
    },
    de: {
      drop: 'Video hier ablegen oder auswählen',
      dropHint: 'MP4, MOV (wie Handys filmen) oder WebM.',
      another: 'Anderes Video',
      how: 'Wie langsam',
      slower: 'langsamer',
      smooth: 'flüssig',
      stutters: 'ruckelt',
      opens: 'Dein Video öffnet im langsamsten Tempo, das noch flüssig aussieht.',
      slowest: 'Mit {fps} fps ist {k}× das Langsamste, das noch flüssig aussieht.',
      alsoSmooth: 'Mit {fps} fps ist das flüssig. {k}× wäre es auch.',
      tooSlow: 'Mit {fps} fps ruckelt das etwas. {k}× ist flüssig.',
      tooFew: 'Dieses Video hat {fps} fps, zu wenige Bilder für eine flüssige Zeitlupe. Die Zeitlupe deiner Handykamera nimmt mehr auf.',
      part: 'Verlangsamen',
      all: 'Das ganze Video',
      one: 'Nur ein Moment',
      oneHint: 'Zieh die Ränder unter dem Bild um den Moment. Der Rest läuft in normalem Tempo.',
      sound: 'Ton',
      slowed: 'Wird mit langsamer',
      off: 'Aus',
      deeper: 'Je langsamer, desto tiefer klingt er.',
      noSound: 'Dieses Video hat keinen Ton.',
      length: 'Länge',
      result: 'Ergebnis',
      about: 'etwa {size}',
      reading: '{name} wird gelesen…',
      working: 'Wird verlangsamt… {pct} %',
      cancel: 'Abbrechen',
      stopped: 'Abgebrochen.',
      restart: 'Verlangsamen',
      notVideo: '{name} ist kein Video.',
      unreadable: 'Dieser Browser kann {name} nicht öffnen.',
      noVideo: '{name} hat kein Bild: Audio umwandeln nimmt seinen Ton.',
      cantDecode: 'Dieser Browser kann {codec}-Video nicht dekodieren, also {name} nicht verlangsamen.',
      cantEncode: 'Dieser Browser kann kein Video kodieren, also keine Zeitlupe speichern.',
      fallback: 'Dieser Browser kann kein {want} schreiben: er speichert ein MP4 mit {codec}.',
      noAudioEncoder: 'Dieser Browser kann keinen Ton kodieren: das Video wird ohne Ton gespeichert.',
      failed: '{name} ließ sich nicht verlangsamen.',
      tooBig: 'Dieses Video ist zu viel für den Arbeitsspeicher dieses Browsers, und dieses Fenster darf nichts aufs Gerät schreiben (ein privates darf es nicht).',
      noSpace: 'Der Speicherplatz dieses Geräts ist voll: kein Platz für das Ergebnis. Schaff Platz und versuch es noch einmal.',
    },
  });

  // Only the sound is kept: the speed follows from each video, the moment lies in it.
  const o = remember('fps', { mute: false });
  const mark = $derived(shared.decimal);

  /** What was made. */
  interface Made {
    output: Output;
    codec: string;
    drop: Slow['drop'];
  }

  let opened = $state.raw<Opened | null>(null);
  let url = $state<string | null>(null);
  let thumbs = $state.raw<HTMLCanvasElement[]>([]);
  /** The video being read, by name. */
  let reading = $state<string | null>(null);
  let errors = $state<string[]>([]);
  let pct = $state(0);
  let working = $state(false);
  let generation = $state(0);
  let target = $state.raw<Target | null>(null);

  function note(text: string) {
    if (!errors.includes(text)) errors = [...errors, text];
  }

  // ── How slow, and which part ──────────────────────────────────────────────────────────

  /** The speed tapped; null while the video's own is in force. */
  let asked = $state<Speed | null>(null);
  const fps = $derived(opened?.fps ?? 0);
  const speed = $derived<Speed | null>(asked ?? (opened ? openingSpeed(fps) : null));
  const says = $derived.by(() => {
    if (!opened || !speed) return w('opens');
    const n = formatNumber(fps, mark, { max: fps < 24 ? 1 : 0 });
    const best = slowestSmooth(fps);
    if (!best) return w('tooFew', { fps: n });
    if (speed === best) return w('slowest', { fps: n, k: best });
    return w(smooth(fps, speed) ? 'alsoSmooth' : 'tooSlow', { fps: n, k: best });
  });

  let part = $state<'all' | 'one'>('all');
  /** The moment while an edge is dragged, and once the drag ends: the result is made for that. */
  let span = $state.raw<Span>({ start: 0, end: 0 });
  let kept = $state.raw<Span>({ start: 0, end: 0 });

  const sound = $derived(!!opened?.audio && !o.mute);
  const source = $derived(opened ? { fps, duration: opened.duration, bps: opened.videoBps, sound: sound && !!target?.audio } : null);
  const plan = $derived(source && speed ? planFor(source, speed, part === 'one' ? kept : null) : null);
  /** As long as it'll be, following a drag. */
  const length = $derived(source && speed ? planFor(source, speed, part === 'one' ? span : null).duration : 0);

  let speeds = $state<HTMLDivElement>();
  function speedKey(e: KeyboardEvent) {
    const by = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!by) return;
    e.preventDefault();
    const at = speed ? SPEEDS.indexOf(speed) : by > 0 ? -1 : 0;
    asked = SPEEDS[(at + by + SPEEDS.length) % SPEEDS.length];
    queueMicrotask(() => speeds?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus());
  }

  // ── The video in ──────────────────────────────────────────────────────────────────────

  function problemText(file: File, error: unknown): string {
    if (error instanceof Problem) {
      if (error.code === 'noVideo') return w('noVideo', { name: file.name });
      if (error.code === 'cantDecode') return w('cantDecode', { codec: codecName(opened?.codec) || '?', name: file.name });
      if (error.code === 'cantEncode') return w('cantEncode');
      if (error.code === 'tooBig') return w('tooBig');
      if (error.code === 'noSpace') return w('noSpace');
      return w('unreadable', { name: file.name });
    }
    return w('failed', { name: file.name });
  }

  // One video read at a time: a newer pick, Remove or Cancel drops what an older one still reads.
  const videos = opener();

  async function add(list: File[]) {
    const file = list[0];
    if (!file) return;
    errors = [];
    if (!isVideo(file)) return note(w('notVideo', { name: file.name }));
    reading = file.name;
    try {
      const next = await videos.open(file);
      if (!next) return;
      // A speed tapped before the first video is meant for it; the next one picks its own again.
      if (opened) asked = null;
      release();
      opened = next;
      url = URL.createObjectURL(file);
      part = 'all';
      span = kept = firstMoment(next.duration, 1 / Math.max(1, next.fps));
      stoppedAt = null;
      generation++;
      reading = null;
      const mine = generation;
      void targetFor(next).then((t) => {
        if (mine === generation) target = t;
      });
      void thumbnails(next, 24, 120, () => opened !== next).then((got) => {
        if (opened === next) thumbs = got;
      });
    } catch (error) {
      note(problemText(file, error));
      reading = null;
    }
  }

  function stopReading() {
    videos.cancel();
    reading = null;
  }

  function release() {
    // A moment later: Safari's engine is still reading for the preview as it goes, and would log it.
    const old = url;
    if (old) setTimeout(() => URL.revokeObjectURL(old), 1000);
    url = null;
    if (opened) jobs.forget(opened.file);
    closeVideo(opened);
    opened = null;
    target = null;
    thumbs = [];
    working = false;
  }

  function remove() {
    stopReading();
    release();
    asked = null;
    errors = [];
    // Nothing left to lose.
    clear();
  }

  $effect(() => () => untrack(release));

  // ── Slowing it down ───────────────────────────────────────────────────────────────────

  const jobKey = $derived(`${generation}|${speed}|${part === 'one' ? spanKey(kept) : 'all'}|${sound}|${target?.video}|${target?.container}|${shared.names}`);
  /** What Cancel stopped: it stays stopped until something changes, or Slow it down is tapped. */
  let stoppedAt = $state<string | null>(null);
  const stopped = $derived(stoppedAt === jobKey);
  const ready = $derived(!!opened && !!plan && !!target?.video && !stopped);

  const jobs = perFile<Made>(
    () => (ready && opened ? [opened.file] : []),
    () => jobKey,
    (file, stale) => untrack(() => make(file, stale)),
    (made) => void made.drop(),
  );

  async function make(file: File, stale: () => boolean): Promise<Made> {
    const v = opened!;
    const p = plan!;
    const t = target!;
    const names = shared.names;
    working = true;
    pct = 0;
    try {
      const done = await slowDown(v, t, p, o.mute, {
        stale,
        progress: (x) => !stale() && (pct = Math.floor(x * 100)),
      });
      const ext = done.container === 'webm' ? 'webm' : 'mp4';
      return { output: { blob: done.blob, name: outName(file.name, slowSuffix(p.k), ext, names) }, codec: done.codec, drop: done.drop };
    } finally {
      if (!stale()) working = false;
    }
  }

  function cancel() {
    stoppedAt = jobKey;
    working = false;
  }

  const job = $derived(opened ? jobs.get(opened.file) : undefined);
  const done = $derived(job?.value);
  const failed = $derived(job && job.error !== undefined && !(job.error instanceof Stale) ? problemText(opened!.file, job.error) : null);
  const outputs = $derived(done ? [done.output] : null);
  const nextItems = $derived(done && target ? [{ file: new File([done.output.blob], done.output.name, { type: MIME[target.container] }) }] : null);

  // The inbox (a video dropped on the home, or a result from another tool) goes straight in, once.
  const given = untrack(() => filesOf(items));
  if (given.length) void add(given);
</script>

<div class="cols">
  <div class="stack">
    {#if opened && url}
      <figure class="plate">
        {#key generation}
          <Player
            src={url}
            duration={opened.duration}
            fps={opened.fps}
            width={opened.width}
            height={opened.height}
            {thumbs}
            speed={speed ?? 2}
            span={part === 'one' ? span : null}
            {sound}
            onspan={(next, done) => {
              span = next;
              if (done) kept = next;
            }}
          />
        {/key}
      </figure>
    {:else}
      <DropWell accept={VIDEO_FILES} title={w('drop')} hint={w('dropHint')} onfiles={add} />
    {/if}
    {#if reading}
      <p class="note reading" aria-live="polite">
        <span>{w('reading', { name: reading })}</span>
        <button type="button" class="btn small" onclick={stopReading}>{w('cancel')}</button>
      </p>
    {/if}
    {#each errors as err (err)}<p class="note bad" role="alert">{err}</p>{/each}
  </div>

  <div class="stack asks">
    <dl class="spec">
      <div class="wide">
        <dt>{w('how')}</dt>
        <dd>
          <div class="speeds" role="radiogroup" aria-label={w('how')} tabindex="-1" bind:this={speeds} onkeydown={speedKey}>
            {#each SPEEDS as k, i (k)}
              <button type="button" role="radio" aria-checked={speed === k} tabindex={speed === k || (!speed && i === 0) ? 0 : -1} onclick={() => (asked = k)}>
                <b>{k}×</b>
                <span>{w('slower')}</span>
                {#if opened}<i>{w(smooth(fps, k) ? 'smooth' : 'stutters')}</i>{/if}
              </button>
            {/each}
          </div>
          <span class="note" aria-live="polite">{says}</span>
        </dd>
      </div>
      {#if opened}
        <div class="wide">
          <dt>{w('part')}</dt>
          <dd>
            <Seg
              label={w('part')}
              value={part}
              options={[
                { value: 'all' as const, label: w('all') },
                { value: 'one' as const, label: w('one') },
              ]}
              onchange={(v) => (part = v)}
            />
            {#if part === 'one'}<span class="note">{w('oneHint')}</span>{/if}
          </dd>
        </div>
      {/if}
      <div>
        <dt>{w('sound')}</dt>
        <dd>
          {#if opened && !opened.audio}
            <span class="note">{w('noSound')}</span>
          {:else}
            <Seg
              label={w('sound')}
              value={o.mute ? 'off' : 'slow'}
              options={[
                { value: 'slow', label: w('slowed') },
                { value: 'off', label: w('off') },
              ]}
              onchange={(v) => (o.mute = v === 'off')}
            />
            {#if sound}<span class="note">{w(target && !target.audio ? 'noAudioEncoder' : 'deeper')}</span>{/if}
          {/if}
        </dd>
      </div>
      {#if opened && plan}
        <div>
          <dt>{w('length')}</dt>
          <dd><div class="big"><b>{formatLength(length, mark)}</b><s>{formatLength(opened.duration, mark)}</s></div></dd>
        </div>
        <div>
          <dt>{w('result')}</dt>
          <dd>
            {#if target && !target.video}
              <span class="note bad" role="alert">{w('cantEncode')}</span>
            {:else if done}
              <div class="big"><b>{formatBytes(done.output.blob.size, mark)}</b></div>
              {#if target?.fellBack}<span class="note">{w('fallback', { want: opened.format, codec: codecName(done.codec) })}</span>{/if}
            {:else if failed}
              <span class="note bad" role="alert">{failed}</span>
            {:else if stopped}
              <span class="note">{w('stopped')}</span>
              <button type="button" class="btn small" onclick={() => (stoppedAt = null)}>{w('restart')}</button>
            {:else if working || jobs.busy}
              <span class="note" aria-live="polite">{w('working', { pct })}</span>
              <button type="button" class="btn small" onclick={cancel}>{w('cancel')}</button>
            {:else}
              <span class="note">{w('about', { size: formatBytes(plan.bytes, mark) })}</span>
            {/if}
          </dd>
        </div>
      {/if}
    </dl>

    {#if opened}
      <SaveButton {outputs} busy={jobs.busy} tool={tool.id} />
      <NextTools items={nextItems} from={tool.id} prefer={['trim', 'vshrink', 'gif']} />
    {/if}
  </div>

  {#if opened}
    <div class="stack">
      <FileRow name={opened.file.name} meta={formatBytes(opened.file.size, mark)} icon={Film} onremove={remove} />
      <DropWell accept={VIDEO_FILES} compact title={w('another')} onfiles={add} />
    </div>
  {/if}
</div>

<style>
  /* The one question: three plates, the chosen one in the highlighter's yellow. */
  .speeds {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
    width: 100%;
    max-width: 420px;
    outline: none;
  }

  .speeds button {
    display: grid;
    justify-items: center;
    gap: 1px;
    padding: 9px 2px;
    border: 1.5px solid var(--ink);
    border-radius: 2px;
    background: var(--card);
  }

  .speeds b {
    font-size: 24px;
    font-weight: 800;
    letter-spacing: -0.03em;
    line-height: 1.1;
  }

  .speeds span {
    font-size: 14px;
    font-weight: 600;
    line-height: 1.3;
  }

  .speeds i {
    font-size: 13px;
    font-style: normal;
    line-height: 1.3;
    color: var(--ink-2);
  }

  .speeds [aria-checked='true'] {
    background: var(--mark);
  }

  .speeds [aria-checked='true'],
  .speeds [aria-checked='true'] i {
    color: var(--mark-ink);
  }

  @media (hover: hover) and (pointer: fine) {
    .speeds button[aria-checked='false']:hover {
      background: var(--sunk);
    }
  }

  /* On a phone the questions take the row's whole width, their labels above, and come right under the
     picture; the file, and the well for another, after them. */
  @media (max-width: 759px) {
    .spec > .wide {
      grid-template-columns: minmax(0, 1fr);
      gap: 8px;
    }
  }

  /* On a computer the file stands under the picture again, beside the questions. */
  @media (min-width: 760px) {
    .cols {
      grid-template-rows: auto 1fr;
      row-gap: 12px;
    }

    .asks {
      grid-column: 2;
      grid-row: 1 / span 2;
    }
  }

  /* The line while a video is read, with its Cancel beside it. */
  .note.reading {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
    overflow-wrap: anywhere;
  }

  .note.reading span {
    min-width: 0;
  }
</style>
